/**
 * tasksScript.js — the Apps Script the user runs in their own Google account so
 * that this app, and nothing else that lacks the key, can use their Google Tasks.
 * Version 1 could not change a task's text or date, or make a list.
 */
export const SCRIPT_VERSION = 2

export const tasksScript = (key) => `// LNbook sync. Keep this key private: it opens your Google Tasks to the app.
var KEY = '${key}';
var VERSION = ${SCRIPT_VERSION};

function doGet() {
  return reply({ ok: true, app: 'LNbook' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var ask = JSON.parse(e.postData.contents);
    if (ask.key !== KEY) return reply({ ok: false, error: 'key' });
    if (typeof Tasks === 'undefined') return reply({ ok: false, error: 'service' });
    lock.waitLock(20000);
    if (ask.newList) return reply({ ok: true, id: Tasks.Tasklists.insert({ title: ask.newList }).id });
    return reply(ask.push ? change(ask.push) : read(ask));
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// Every open task, and those finished since ask.since, in all lists but ask.off
function read(ask) {
  var lists = pages(function (page) { return Tasks.Tasklists.list({ maxResults: 100, pageToken: page }); })
    .map(function (l) { return { id: l.id, title: l.title }; });
  var tasks = [];
  lists.forEach(function (list) {
    if ((ask.off || []).indexOf(list.id) >= 0) return;
    var seen = {};
    [
      { showCompleted: false, maxResults: 100 },
      { showCompleted: true, showHidden: true, completedMin: ask.since + 'T00:00:00.000Z', maxResults: 100 }
    ].forEach(function (want) {
      pages(function (page) {
        if (page) want.pageToken = page;
        return Tasks.Tasks.list(list.id, want);
      }).forEach(function (t) {
        if (seen[t.id] || t.deleted) return;
        seen[t.id] = true;
        tasks.push({
          g: t.id, l: list.id, title: t.title || '', notes: t.notes || '', parent: t.parent || '', pos: t.position || '',
          date: t.due ? t.due.slice(0, 10) : '', done: t.status === 'completed' ? t.completed || new Date().toISOString() : ''
        });
      });
    });
  });
  return { ok: true, version: VERSION, lists: lists, tasks: tasks };
}

function pages(get) {
  var items = [];
  var page = null;
  do {
    var answer = get(page);
    items = items.concat(answer.items || []);
    page = answer.nextPageToken;
  } while (page);
  return items;
}

function change(push) {
  var missing = [];
  // A task that is gone from Google is reported, not an error
  var attempt = function (task, run) {
    try {
      run();
    } catch (err) {
      if (!/not found/i.test(String(err && err.message || err))) throw err;
      missing.push(task.g);
    }
  };
  (push.done || []).forEach(function (t) {
    attempt(t, function () {
      Tasks.Tasks.patch(t.done ? { status: 'completed' } : { status: 'needsAction', completed: null }, t.l, t.g);
    });
  });
  (push.edit || []).forEach(function (t) {
    attempt(t, function () {
      Tasks.Tasks.patch({ title: t.title, notes: t.notes, due: t.date ? t.date + 'T00:00:00.000Z' : null }, t.l, t.g);
    });
  });
  (push.remove || []).forEach(function (t) {
    attempt(t, function () { Tasks.Tasks.remove(t.l, t.g); });
  });
  // Remembered for a while, so that asking twice doesn't add a task twice
  var cache = CacheService.getScriptCache();
  var added = {};
  (push.add || []).forEach(function (t) {
    var g = cache.get(t.id);
    if (!g) {
      var task = { title: t.title, notes: t.notes };
      if (t.date) task.due = t.date + 'T00:00:00.000Z';
      g = Tasks.Tasks.insert(task, push.to).id;
      cache.put(t.id, g, 21600);
    }
    added[t.id] = g;
  });
  return { ok: true, added: added, missing: missing };
}
`
