/**
 * sheetScript.js — the Apps Script the user pastes into their habit sheet. It
 * lets this app, and nothing else that lacks the key, read and tick the sheet.
 *
 * The sheet: one tab per month ("Dec 2026") with a "Protocols" row that holds
 * the day numbers, one row per habit under it, then "TOTAL". Optional tabs:
 * GYM PLAN (weekday, workout, exercise, sets, note) and STUDY PLAN, which the
 * script can add.
 *
 * It only ever writes to habit cells, to STUDY PLAN, to the exercises in GYM
 * PLAN, and new habit rows.
 */
export const SCRIPT_VERSION = 1

export const sheetScript = (key) => `// LNbook sync. Keep this key private: it opens your sheet to the app.
var KEY = '${key}';
var VERSION = ${SCRIPT_VERSION};
var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
var DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
var STUDY = 'STUDY PLAN';

function doGet() {
  return reply({ ok: true, app: 'LNbook' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var ask = JSON.parse(e.postData.contents);
    if (ask.key !== KEY) return reply({ ok: false, error: 'key' });
    lock.waitLock(20000);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tabs = monthTabs(ss);
    if (ask.createStudy) createStudy(ss);
    if (ask.addHabit) addHabit(tabs, ask.addHabit);
    setCells(tabs, ask.set || []);
    changeStudy(ss, ask.study || {});
    if (ask.gym) setGym(ss, ask.gym);
    SpreadsheetApp.flush();

    var months = {};
    var gids = {};
    Object.keys(tabs).forEach(function (month) {
      gids[month] = tabs[month].getSheetId();
      if (ask.months === 'all' || (ask.months || []).indexOf(month) >= 0) {
        var grid = readGrid(tabs[month]);
        if (grid) months[month] = { habits: grid.habits.map(function (h) { return [h.name, h.values]; }), plan: grid.plan };
      }
    });
    return reply({
      ok: true, version: VERSION, id: ss.getId(), name: ss.getName(),
      months: months, gids: gids, gymWeek: readGym(ss), study: readStudy(ss)
    });
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// '2026-12' -> tab "Dec 2026"
function monthTabs(ss) {
  var tabs = {};
  ss.getSheets().forEach(function (sheet) {
    var match = sheet.getName().trim().match(/^([A-Za-z]{3})[a-z]*\\s+(\\d{4})$/);
    var n = match ? MONTHS.indexOf(match[1].toLowerCase()) : -1;
    if (n >= 0) tabs[match[2] + '-' + ('0' + (n + 1)).slice(-2)] = sheet;
  });
  return tabs;
}

function readGrid(sheet) {
  var rows = sheet.getDataRange().getDisplayValues();
  var head = -1;
  for (var r = 0; r < rows.length && head < 0; r++) if (rows[r][0].trim().toLowerCase() === 'protocols') head = r;
  if (head < 0) return null;
  var columns = []; // columns[0] is where day 1 is
  rows[head].forEach(function (text, c) {
    var day = /^\\d{1,2}$/.test(text.trim()) ? Number(text) : 0;
    if (c > 0 && day === columns.length + 1) columns.push(c);
  });
  var pick = function (row) { return columns.map(function (c) { return row[c].trim(); }); };
  var habits = [];
  for (r = head + 1; r < rows.length; r++) {
    var name = rows[r][0].trim();
    if (name.toUpperCase() === 'TOTAL') break;
    if (name) habits.push({ name: name, row: r + 1, values: pick(rows[r]) });
  }
  var plan = null;
  for (; r < rows.length; r++) if (/^plan\\b/i.test(rows[r][0].trim())) plan = pick(rows[r]);
  return { habits: habits, plan: plan, columns: columns };
}

function setCells(tabs, cells) {
  var grids = {};
  cells.forEach(function (cell) {
    if (['✓', '✗', '-', ''].indexOf(cell.value) < 0) return;
    var month = cell.date.slice(0, 7);
    if (!tabs[month]) return;
    var grid = grids[month] = grids[month] || readGrid(tabs[month]);
    var habit = grid && grid.habits.filter(function (h) { return h.name === cell.habit; })[0];
    var column = grid && grid.columns[Number(cell.date.slice(8)) - 1];
    if (!habit || column === undefined) return;
    var range = tabs[month].getRange(habit.row, column + 1);
    if (range.getFormula()) return;
    if (cell.value) range.setValue(cell.value); else range.clearContent();
  });
}

// A new last row in this and later months. It goes in above the last habit and
// the two swap places, so that totals and charts grow to include it.
function addHabit(tabs, ask) {
  Object.keys(tabs).forEach(function (month) {
    if (month < ask.from) return;
    var sheet = tabs[month];
    var grid = readGrid(sheet);
    if (!grid || !grid.habits.length) return;
    if (grid.habits.some(function (h) { return h.name === ask.name; })) return;
    var row = grid.habits[grid.habits.length - 1].row;
    var width = sheet.getLastColumn();
    sheet.insertRowBefore(row);
    sheet.getRange(row + 1, 1, 1, width).copyTo(sheet.getRange(row, 1, 1, width));
    sheet.getRange(row + 1, 1).setValue(plain(ask.name));
    sheet.getRange(row + 1, grid.columns[0] + 1, 1, grid.columns.length).clearContent();
  });
}

// The day blocks of GYM PLAN, with the sheet rows they are in
function gymBlocks(ss) {
  var sheet = ss.getSheetByName('GYM PLAN');
  if (!sheet) return null;
  var blocks = [];
  var block = null;
  sheet.getDataRange().getDisplayValues().forEach(function (row, i) {
    var cell = function (c) { return (row[c] || '').trim(); };
    var first = cell(0).toUpperCase();
    if (DAYS.indexOf(first) >= 0) {
      block = { day: DAYS.indexOf(first), title: cell(1), note: cell(4), first: i + 1, last: i + 1, items: [] };
      blocks.push(block);
    } else if (first) {
      block = null;
    }
    if (block && cell(2).length > 1) {
      block.last = i + 1;
      block.items.push({ name: cell(2), sets: cell(3), note: first ? '' : cell(4) });
    }
  });
  return blocks;
}

function readGym(ss) {
  var blocks = gymBlocks(ss);
  if (!blocks) return null;
  var week = {};
  blocks.forEach(function (b) { week[b.day] = { title: b.title, note: b.note, items: b.items }; });
  return week;
}

// Replaces one workout's exercises. ask.was is what the app showed.
function setGym(ss, ask) {
  var block = (gymBlocks(ss) || []).filter(function (b) { return b.title === ask.title; })[0];
  var text = function (items) { return JSON.stringify(items.map(function (i) { return [i.name, i.sets, i.note]; })); };
  if (!block || text(block.items) !== text(ask.was) || block.last - block.first + 1 !== block.items.length) {
    throw new Error('this workout was changed in the sheet. Sync, then try again.');
  }
  if (!ask.items.length) return;
  var sheet = ss.getSheetByName('GYM PLAN');
  var extra = ask.items.length - block.items.length;
  if (extra > 0) sheet.insertRowsAfter(block.last, extra);
  if (extra < 0) sheet.deleteRows(block.last + extra + 1, -extra);
  ask.items.forEach(function (item, i) {
    // As text, or Sheets would read reps like 8-10 as a date
    sheet.getRange(block.first + i, 3, 1, 2).setNumberFormat('@').setValues([[plain(item.name), plain(item.sets)]]);
    if (i > 0) sheet.getRange(block.first + i, 5).setValue(plain(item.note)); // the first row's note is the day's
  });
}

// ── STUDY PLAN: Date | Time | Task | Done | ID ──
function createStudy(ss) {
  if (ss.getSheetByName(STUDY)) return;
  var sheet = ss.insertSheet(STUDY, ss.getSheets().length);
  sheet.getRange(1, 1, 1, 5).setValues([['Date', 'Time', 'Task', 'Done', 'ID']]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.getRange('A2:A').setNumberFormat('yyyy-mm-dd');
  sheet.getRange('B2:B').setNumberFormat('h:mm am/pm');
  sheet.getRange('D2:D').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['✓', '✗'], true).build());
  sheet.setColumnWidth(3, 320);
  sheet.hideColumns(5);
}

function readStudy(ss) {
  var sheet = ss.getSheetByName(STUDY);
  if (!sheet) return null;
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var range = sheet.getRange(2, 1, last - 1, 5);
  var values = range.getValues();
  var shown = range.getDisplayValues();
  var zone = ss.getSpreadsheetTimeZone();
  var rows = [];
  values.forEach(function (row, i) {
    var task = shown[i][2].trim();
    if (!task) return;
    var id = shown[i][4].trim();
    if (!id) {
      id = 'study_' + Utilities.getUuid().slice(0, 8);
      sheet.getRange(i + 2, 5).setValue(id);
    }
    rows.push({
      id: id, row: i + 2, task: task, done: shown[i][3].trim() === '✓',
      date: row[0] instanceof Date ? Utilities.formatDate(row[0], zone, 'yyyy-MM-dd') : readDate(shown[i][0]),
      time: readTime(shown[i][1])
    });
  });
  return rows;
}

// Typed as text: 2026-12-28, or day first: 28/12/2026
function readDate(text) {
  var m = text.trim().match(/^(\\d{4})-(\\d{1,2})-(\\d{1,2})$/);
  if (!m) {
    m = text.trim().match(/^(\\d{1,2})[\\/.-](\\d{1,2})[\\/.-](\\d{4})$/);
    if (m) m = [m[0], m[3], m[2], m[1]];
  }
  if (!m || m[2] < 1 || m[2] > 12 || m[3] < 1 || m[3] > 31) return '';
  return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
}

// "9 AM", "8:30 pm" or "14:00" -> "09:00", "20:30", "14:00"
function readTime(text) {
  var m = text.trim().match(/^(\\d{1,2})(?:[:.](\\d{2}))?(?::\\d{2})?\\s*([ap])?\\.?m?\\.?$/i);
  if (!m) return '';
  var hour = Number(m[1]);
  if (m[3]) hour = hour % 12 + (m[3].toLowerCase() === 'p' ? 12 : 0);
  return hour > 23 || Number(m[2] || 0) > 59 ? '' : ('0' + hour).slice(-2) + ':' + (m[2] || '00');
}

function changeStudy(ss, ask) {
  var sheet = ss.getSheetByName(STUDY);
  if (!sheet) return;
  var rowOf = {};
  (readStudy(ss) || []).forEach(function (r) { rowOf[r.id] = r.row; });
  (ask.done || []).forEach(function (t) {
    if (rowOf[t.id]) sheet.getRange(rowOf[t.id], 4).setValue(t.done ? '✓' : '');
  });
  (ask.save || []).forEach(function (t) {
    var row = rowOf[t.id];
    if (!row) {
      row = sheet.getLastRow() + 1;
      rowOf[t.id] = row;
      sheet.getRange(row, 5).setValue(t.id);
    }
    sheet.getRange(row, 1, 1, 4).setValues([[t.date, t.time, plain(t.task), t.done ? '✓' : '']]);
  });
  (ask.remove || []).map(function (id) { return rowOf[id]; }).filter(Boolean)
    .sort(function (a, b) { return b - a; })
    .forEach(function (row) { sheet.deleteRow(row); });
}

// Text that starts like a formula stays text
function plain(text) {
  return /^[=+@-]/.test(text) ? "'" + text : text;
}
`
