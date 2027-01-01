package com.lifetracker.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.text.format.DateFormat;
import android.util.Log;
import com.getcapacitor.JSObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Calendar;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.UUID;

/**
 * The connection to a Fastrack watch (and others that offer service 8800). One for the
 * whole app: the pages use it through WatchPlugin, notifications through WatchNotices,
 * and WatchService keeps it alive while the app is closed.
 *
 * The watch has three channels: 8801 for commands, each answered by the watch; 8802 for
 * what the watch wants from the phone; 8803 for health data, each answered by the phone.
 * What a command holds is written in src/lib/watchWire.js.
 *
 * Everything runs on the main thread.
 */
@SuppressLint("MissingPermission") // checked in allowed()
final class WatchLink {

    interface Ear {
        void hear(String event, JSObject data);
    }

    /** `fields` is null when the watch said no or nothing at all. */
    interface Answer {
        void done(int id, byte[] fields);
    }

    static final int READ = 2;
    static final int INFO = 3;
    static final int TIME = 5;
    static final int BIND = 6;
    static final int BATTERY = 9;
    static final int NOTICE = 19;
    static final int BLUETOOTH = 59;
    static final int CALL_ADDRESS = 62;

    private static final String TAG = "WatchLink";
    private static final long CONNECT_TIME = 20_000;
    private static final long ANSWER_TIME = 5_000;
    private static final long CONFIRM_TIME = 90_000;
    private static final int FILE_ANSWER = 9000;
    private static final int FILE_OFFER = 9001;
    private static final int FILE_PART = 2048; // after this much the watch says that it has it
    private static final int FACE = 7;
    private static final long FILE_TIME = 30_000;
    private static final int PIECE = 128; // what the watch is asked to take at once
    private static final long MOST_DATA = 8_000_000;

    private static final UUID SERVICE = standard("8800");
    private static final UUID COMMANDS = standard("8801");
    private static final UUID REQUESTS = standard("8802");
    private static final UUID DATA = standard("8803");
    private static final UUID FILES = standard("9900"); // the service that takes watch faces
    private static final UUID FILE_TALK = standard("9901");
    private static final UUID FILE_BYTES = standard("9902");
    private static final UUID NOTIFY_SWITCH = standard("2902");

    @SuppressLint("StaticFieldLeak") // the application, which lives as long as this
    private static WatchLink only;

    static WatchLink get(Context context) {
        if (only == null) only = new WatchLink(context.getApplicationContext());
        return only;
    }

    private static UUID standard(String code) {
        return UUID.fromString("0000" + code + "-0000-1000-8000-00805f9b34fb");
    }

    private static final class Message {
        UUID channel;
        byte[] frame;
        int sent;
        int id; // 0 when no answer comes
        int reads; // what a READ asks for
        long wait;
        Answer answer;
    }

    final Context context;
    final Handler main = new Handler(Looper.getMainLooper());
    private final SharedPreferences saved;
    private final WatchPhone phone;
    private final ArrayDeque<Message> waiting = new ArrayDeque<>();
    private final ArrayDeque<BluetoothGattCharacteristic> toOpen = new ArrayDeque<>();
    private final Map<UUID, WatchWire.Pieces> pieces = new HashMap<>();
    private final Runnable tooSlow = this::lost;
    private final Runnable noAnswer = () -> answered(0, null);
    private Ear ear;
    private BluetoothGatt gatt;
    private Message writing;
    private Message asked;
    private int piece = 20;
    private int tries;
    private boolean patient; // waiting for a watch that may be far away
    private String state = "off";
    private int battery = -1;
    private boolean charging;
    private String firmware = "";

    private WatchLink(Context context) {
        this.context = context;
        saved = context.getSharedPreferences("watch", Context.MODE_PRIVATE);
        phone = new WatchPhone(this);
        context.registerReceiver(new BroadcastReceiver() {
            @Override
            public void onReceive(Context from, Intent intent) {
                int now = intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.ERROR);
                if (address() == null) return;
                if (now == BluetoothAdapter.STATE_ON) resume(false);
                else if (now == BluetoothAdapter.STATE_TURNING_OFF || now == BluetoothAdapter.STATE_OFF) {
                    close();
                    state("waiting");
                }
            }
        }, new IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED));
    }

    // ── What is remembered ──────────────────────────────────────────────

    SharedPreferences saved() {
        return saved;
    }

    String address() {
        return saved.getString("address", null);
    }

    /** Stay connected while the app is closed. */
    boolean stays() {
        return saved.getBoolean("stay", true);
    }

    WatchPhone phone() {
        return phone;
    }

    boolean ready() {
        return "connected".equals(state);
    }

    JSObject status() {
        JSObject now = new JSObject().put("state", state).put("name", saved.getString("name", "")).put("firmware", firmware);
        if (address() != null) now.put("id", address());
        if (battery >= 0) now.put("battery", battery).put("charging", charging);
        return now;
    }

    void listen(Ear ear) {
        this.ear = ear;
    }

    /** Only the one that listens now: a new screen may have opened before the old one closed. */
    void stopListening(Ear old) {
        if (ear == old) ear = null;
    }

    void tell(String event, JSObject data) {
        if (ear != null) ear.hear(event, data);
    }

    private void state(String now) {
        state = now;
        tell("state", status());
        WatchService.update(context);
    }

    // ── Connecting ──────────────────────────────────────────────────────

    private BluetoothAdapter adapter() {
        BluetoothManager manager = (BluetoothManager) context.getSystemService(Context.BLUETOOTH_SERVICE);
        return manager == null ? null : manager.getAdapter();
    }

    boolean allowed() {
        return adapter() != null && (Build.VERSION.SDK_INT < Build.VERSION_CODES.S
            || context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED);
    }

    /** A watch the user has just chosen. Its wearer doesn't have to agree again after only logging out of this account. */
    void connect(String address, String name, String account) {
        close();
        SharedPreferences.Editor edit = saved.edit().putString("address", address).putString("name", name);
        if (!address.equals(address())) {
            edit.remove("user").remove("known");
            dataFile().delete();
            String user = saved.getString("before " + account + " " + address, null);
            if (user != null) edit.putString("user", user).putBoolean("known", true);
        }
        edit.apply();
        battery = -1;
        firmware = "";
        tries = 0;
        open(false);
    }

    /** The watch from last time. `near`: someone is looking at the app, so try at once. */
    void resume(boolean near) {
        if (address() == null || !allowed() || ready() || "confirm".equals(state)) return;
        if (gatt != null && !(near && patient)) return;
        boolean known = saved.getBoolean("known", false);
        close();
        tries = 0;
        open(known && !near);
    }

    /** `account` is who logs out and will want it back; null when the watch is to be forgotten. */
    void disconnect(String account) {
        close();
        SharedPreferences.Editor edit = saved.edit();
        if (account != null && address() != null && saved.getBoolean("known", false)) {
            edit.putString("before " + account + " " + address(), saved.getString("user", null));
        } else {
            for (String name : saved.getAll().keySet()) if (name.startsWith("before ")) edit.remove(name);
        }
        edit.remove("address").remove("name").remove("user").remove("known").apply();
        dataFile().delete();
        state("off");
    }

    /** Lets go of it for now. */
    void pause() {
        if (address() == null) return;
        close();
        state("waiting");
    }

    /** `patiently` takes as long as it needs and costs next to no battery, but is slower for a watch that is near. */
    private void open(boolean patiently) {
        if (!allowed() || !adapter().isEnabled()) {
            state("waiting");
            return;
        }
        patient = patiently;
        gatt = device(address()).connectGatt(context, patiently, events, BluetoothDevice.TRANSPORT_LE, BluetoothDevice.PHY_LE_1M_MASK, main);
        if (!patiently) main.postDelayed(tooSlow, CONNECT_TIME);
        state(saved.getBoolean("known", false) ? "waiting" : "connecting");
    }

    /** As in BandPlugin: after a restart the phone has forgotten what kind of address it is. */
    private BluetoothDevice device(String address) {
        BluetoothDevice device = adapter().getRemoteDevice(address);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && device.getType() == BluetoothDevice.DEVICE_TYPE_UNKNOWN && "CDEF".indexOf(address.charAt(0)) >= 0) {
            return adapter().getRemoteLeDevice(address, BluetoothDevice.ADDRESS_TYPE_RANDOM);
        }
        return device;
    }

    private void close() {
        main.removeCallbacks(tooSlow);
        main.removeCallbacks(noAnswer);
        toOpen.clear();
        pieces.clear();
        piece = 20;
        BluetoothGatt old = gatt;
        gatt = null;
        if (old != null) {
            old.disconnect();
            old.close();
        }
        fileDone("AWAY");
        phone.linkClosed();
        // Whoever still waits for an answer gets none
        ArrayDeque<Message> left = new ArrayDeque<>(waiting);
        waiting.clear();
        if (writing != null) left.add(writing);
        if (asked != null) left.add(asked);
        writing = null;
        asked = null;
        for (Message one : left) if (one.answer != null) one.answer.done(0, null);
    }

    /** Went away, or never came. */
    private void lost() {
        close();
        if (address() == null) return;
        if (saved.getBoolean("known", false)) open(true);
        else if (tries++ < 2) open(false); // the first try often fails for no reason
        else failed("failed");
    }

    private void failed(String why) {
        close();
        if (!saved.getBoolean("known", false)) saved.edit().remove("address").remove("name").apply();
        state(why);
    }

    private final BluetoothGattCallback events = new BluetoothGattCallback() {
        @Override
        public void onConnectionStateChange(BluetoothGatt from, int status, int now) {
            if (from != gatt) return;
            if (now == BluetoothProfile.STATE_CONNECTED) {
                patient = false;
                main.removeCallbacks(tooSlow);
                main.postDelayed(tooSlow, CONNECT_TIME); // until it has answered
                if (!from.requestMtu(PIECE)) from.discoverServices();
            } else if (now == BluetoothProfile.STATE_DISCONNECTED) {
                lost();
            }
        }

        @Override
        public void onMtuChanged(BluetoothGatt from, int mtu, int status) {
            if (from != gatt) return;
            piece = status == BluetoothGatt.GATT_SUCCESS ? Math.max(20, mtu - 3) : 20;
            if (from.getServices().isEmpty()) from.discoverServices();
        }

        @Override
        public void onServicesDiscovered(BluetoothGatt from, int status) {
            if (from != gatt) return;
            BluetoothGattService service = from.getService(SERVICE);
            if (service == null || service.getCharacteristic(COMMANDS) == null) {
                failed("unsupported");
                return;
            }
            toOpen.clear();
            for (UUID channel : new UUID[] { COMMANDS, REQUESTS, DATA }) {
                BluetoothGattCharacteristic one = service.getCharacteristic(channel);
                if (one != null && one.getDescriptor(NOTIFY_SWITCH) != null) toOpen.add(one);
            }
            BluetoothGattCharacteristic files = channel(from, FILE_TALK);
            if (files != null && files.getDescriptor(NOTIFY_SWITCH) != null) toOpen.add(files);
            openNext();
        }

        @Override
        public void onDescriptorWrite(BluetoothGatt from, BluetoothGattDescriptor descriptor, int status) {
            if (from == gatt) openNext();
        }

        @Override
        public void onCharacteristicWrite(BluetoothGatt from, BluetoothGattCharacteristic written, int status) {
            if (from != gatt || writing == null) return;
            if (status != BluetoothGatt.GATT_SUCCESS) {
                lost();
                return;
            }
            if (writing.sent < writing.frame.length) {
                write(0);
                return;
            }
            Message done = writing;
            writing = null;
            if (done.id != 0) {
                asked = done;
                main.postDelayed(noAnswer, done.wait);
            }
            next();
        }

        @Override
        public void onCharacteristicChanged(BluetoothGatt from, BluetoothGattCharacteristic changed) {
            if (from != gatt) return;
            byte[] frame = pieces.computeIfAbsent(changed.getUuid(), one -> new WatchWire.Pieces())
                .add(changed.getValue(), SystemClock.elapsedRealtime());
            if (frame != null) received(changed.getUuid(), WatchWire.idOf(frame), WatchWire.fieldsOf(frame), frame);
        }
    };

    private void openNext() {
        BluetoothGattCharacteristic channel = toOpen.poll();
        if (channel == null) {
            greet();
            return;
        }
        gatt.setCharacteristicNotification(channel, true);
        BluetoothGattDescriptor notify = channel.getDescriptor(NOTIFY_SWITCH);
        notify.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
        if (!gatt.writeDescriptor(notify)) lost();
    }

    // ── Getting to know each other ──────────────────────────────────────

    /** A watch belongs to one user id. Ours is known from before; otherwise the wearer has to agree on the watch. */
    private void greet() {
        read(INFO, (id, info) -> {
            if (info == null) {
                lost();
                return;
            }
            main.removeCallbacks(tooSlow);
            firmware = WatchWire.text(info, 3);
            boolean taken = WatchWire.number(info, 4) == 0;
            String user = taken ? WatchWire.text(info, 5) : "";
            if (!user.isEmpty() && user.equals(saved.getString("user", null))) welcome();
            else askWearer(user);
        });
    }

    /**
     * Keeps the id that the watch's own app gave it. A new one would make the watch a
     * stranger to that app, and some watches empty themselves for a new user.
     */
    private void askWearer(String user) {
        String keep = user.isEmpty() ? String.valueOf(System.currentTimeMillis()) : user;
        state("confirm");
        send(BIND, new WatchWire.Fields().put(4, 60).done(), CONFIRM_TIME, (id, agreed) -> {
            if (gatt == null) return; // the connection broke, which lost() deals with
            if (agreed == null) {
                saved.edit().remove("known").remove("user").apply();
                failed("declined");
                return;
            }
            send(BIND, new WatchWire.Fields().put(1, 2).put(2, keep, 32).put(4, 60).done(), ANSWER_TIME, (again, done) -> {
                if (gatt == null) return;
                if (done == null) {
                    failed("failed");
                    return;
                }
                saved.edit().putString("user", keep).apply();
                welcome();
            });
        });
    }

    private void welcome() {
        saved.edit().putBoolean("known", true).apply();
        tries = 0;
        send(TIME, time(Calendar.getInstance(), DateFormat.is24HourFormat(context)), ANSWER_TIME, null);
        state("connected");
        readBattery();
    }

    static byte[] time(Calendar now, boolean day24) {
        int away = now.get(Calendar.ZONE_OFFSET) + now.get(Calendar.DST_OFFSET);
        int minutes = Math.abs(away) / 60_000;
        return new WatchWire.Fields()
            .put(1, now.get(Calendar.YEAR)).put(2, now.get(Calendar.MONTH) + 1).put(3, now.get(Calendar.DAY_OF_MONTH))
            .put(4, now.get(Calendar.HOUR_OF_DAY)).put(5, now.get(Calendar.MINUTE)).put(6, now.get(Calendar.SECOND))
            .put(7, day24 ? 1 : 0).put(8, away == 0 ? 0 : away > 0 ? 1 : 2).put(9, minutes / 60).put(10, minutes % 60)
            .done();
    }

    void readBattery() {
        read(BATTERY, (id, level) -> {
            if (level == null) return;
            charging = WatchWire.number(level, 1) == 1;
            battery = (int) WatchWire.number(level, 2);
            state(state);
        });
    }

    // ── Sending ─────────────────────────────────────────────────────────

    void read(int what, Answer answer) {
        add(COMMANDS, READ, new WatchWire.Fields().put(1, what).done(), what, ANSWER_TIME, answer);
    }

    void send(int id, byte[] fields, Answer answer) {
        send(id, fields, ANSWER_TIME, answer);
    }

    private void send(int id, byte[] fields, long wait, Answer answer) {
        add(COMMANDS, id, fields, 0, wait, answer);
    }

    /** What the watch asked for on its second channel. */
    void reply(int id, byte[] fields) {
        add(REQUESTS, id, fields, 0, 0, null);
    }

    private void add(UUID channel, int id, byte[] fields, int reads, long wait, Answer answer) {
        if (gatt == null) {
            if (answer != null) answer.done(0, null);
            return;
        }
        Message message = new Message();
        message.channel = channel;
        message.frame = WatchWire.frame(id, fields);
        message.id = wait > 0 ? id : 0;
        message.reads = reads;
        message.wait = wait;
        message.answer = answer;
        waiting.add(message);
        next();
    }

    /** One message at a time. A command waits for the answer to the one before it; the other channels don't. */
    private void next() {
        if (writing != null || gatt == null) return;
        for (Iterator<Message> all = waiting.iterator(); all.hasNext();) {
            Message one = all.next();
            if (one.id != 0 && asked != null) continue;
            all.remove();
            writing = one;
            write(0);
            return;
        }
    }

    private void write(int attempt) {
        if (gatt == null || writing == null) return;
        BluetoothGattCharacteristic channel = channel(gatt, writing.channel);
        if (channel == null) {
            writing = null;
            next();
            return;
        }
        int length = Math.min(piece, writing.frame.length - writing.sent);
        byte[] part = new byte[length];
        System.arraycopy(writing.frame, writing.sent, part, 0, length);
        channel.setValue(part);
        if (gatt.writeCharacteristic(channel)) {
            writing.sent += length;
            return;
        }
        // Android is still busy with something else
        if (attempt > 40) {
            lost();
            return;
        }
        Message same = writing;
        main.postDelayed(() -> { if (writing == same) write(attempt + 1); }, 50);
    }

    private void answered(int id, byte[] fields) {
        main.removeCallbacks(noAnswer);
        Message done = asked;
        asked = null;
        if (done != null && done.answer != null) done.answer.done(id, fields);
        next();
    }

    // ── Sending a watch face ────────────────────────────────────────────

    interface Done {
        /** `problem` is null when it is on the watch. */
        void done(String problem);
    }

    private byte[] file; // while one is being sent
    private Done fileDone;
    private final Runnable fileStuck = () -> fileDone("SLOW");

    private static BluetoothGattCharacteristic channel(BluetoothGatt from, UUID channel) {
        BluetoothGattService service = from.getService(FILE_TALK.equals(channel) || FILE_BYTES.equals(channel) ? FILES : SERVICE);
        return service == null ? null : service.getCharacteristic(channel);
    }

    /** The first four bytes say where the watch is to keep it, and aren't sent with the rest. */
    void putFace(byte[] face, Done done) {
        if (gatt == null || !ready()) done.done("AWAY");
        else if (face.length <= 4 || channel(gatt, FILE_TALK) == null || channel(gatt, FILE_BYTES) == null) done.done("UNSUPPORTED");
        else if (file != null) done.done("REFUSED");
        else {
            file = face;
            fileDone = done;
            gatt.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_HIGH);
            long place = (face[0] & 0xffL) | (face[1] & 0xffL) << 8 | (face[2] & 0xffL) << 16 | (face[3] & 0xffL) << 24;
            int length = face.length - 4;
            main.postDelayed(fileStuck, FILE_TIME);
            add(FILE_TALK, FILE_OFFER, new WatchWire.Fields().put(1, FACE).put(3, length).put(4, length).put(5, WatchWire.check(face, 4))
                .put(6, place).put(7, FILE_PART).put(8, 1).put(9, 1).done(), 0, 0, null);
        }
    }

    private void fileAnswer(byte[] fields) {
        if (file == null) return;
        int status = (int) WatchWire.number(fields, 2);
        long has = WatchWire.number(fields, 3);
        if (status == 5) fileDone(null);
        else if (status == 4) fileDone("BROKEN");
        else if (status != 0 && status != 3) fileDone("REFUSED");
        else if (has >= 0 && has < file.length - 4) {
            main.removeCallbacks(fileStuck);
            main.postDelayed(fileStuck, FILE_TIME);
            int from = (int) has + 4;
            Message part = new Message();
            part.channel = FILE_BYTES;
            part.frame = Arrays.copyOfRange(file, from, Math.min(file.length, from + FILE_PART));
            waiting.add(part);
            tell("face", new JSObject().put("progress", has * 100 / (file.length - 4)));
            next();
        } // it has everything and is still checking it
    }

    private void fileDone(String problem) {
        main.removeCallbacks(fileStuck);
        Done done = fileDone;
        file = null;
        fileDone = null;
        if (done == null) return;
        if (gatt != null) gatt.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_BALANCED);
        done.done(problem);
    }

    // ── Receiving ───────────────────────────────────────────────────────

    private void received(UUID channel, int id, byte[] fields, byte[] frame) {
        if (COMMANDS.equals(channel)) {
            if (asked == null) return;
            if (id == 1) { // "done", or why not
                long about = WatchWire.number(fields, 1);
                if (about != 0 && about != asked.id && about != asked.reads) return; // a late one, for something before
                long problem = WatchWire.number(fields, 2);
                answered(id, asked.reads != 0 || problem != 0 && problem != 3 ? null : fields);
            } else if (id == asked.reads || id == asked.id) {
                answered(id, fields);
            } else if (id == asked.id + 1) { // alarms and habits answer with the next number
                answered(id, WatchWire.number(fields, 1) == 0 ? fields : null);
            }
        } else if (FILE_TALK.equals(channel)) {
            if (id == FILE_ANSWER) fileAnswer(fields);
        } else if (DATA.equals(channel)) {
            if (id <= 3000 || id > 3100 || !keep(frame)) return; // not confirmed, so that the watch keeps it
            add(DATA, 3000, new WatchWire.Fields().put(1, id).put(2, WatchWire.number(fields, 1)).done(), 0, 0, null);
            tell("data", new JSObject());
        } else {
            phone.asked(id, fields);
        }
    }

    // ── Health data, kept until the app has saved it ────────────────────

    private File dataFile() {
        return new File(context.getFilesDir(), "watch-data.bin");
    }

    private boolean keep(byte[] frame) {
        File file = dataFile();
        if (file.length() > MOST_DATA) return false;
        try (FileOutputStream out = new FileOutputStream(file, true)) {
            out.write(frame);
            return true;
        } catch (IOException problem) {
            Log.w(TAG, "Could not keep health data", problem);
            return false;
        }
    }

    byte[] data() {
        try {
            return dataFile().exists() ? Files.readAllBytes(dataFile().toPath()) : new byte[0];
        } catch (IOException problem) {
            return new byte[0];
        }
    }

    /** The first `length` bytes are safe in the app; more may have come in since. */
    void forgetData(int length) {
        byte[] all = data();
        if (all.length <= length) {
            dataFile().delete();
            return;
        }
        try (FileOutputStream out = new FileOutputStream(dataFile())) {
            out.write(all, length, all.length - length);
        } catch (IOException problem) {
            Log.w(TAG, "Could not shorten health data", problem);
        }
    }

    // ── Calls over the watch ────────────────────────────────────────────

    /** Calls use a second, ordinary Bluetooth address, which Android pairs like a headset. */
    void pairForCalls(Answer answer) {
        send(BLUETOOTH, new WatchWire.Fields().put(1, 1).done(), (on, ignored) ->
            read(CALL_ADDRESS, (id, fields) -> {
                String address = fields == null ? "" : WatchWire.text(fields, 1).replaceAll("[^0-9A-Fa-f]", "").toUpperCase();
                if (address.length() == 12) address = address.replaceAll("(..)(?!$)", "$1:");
                if (!BluetoothAdapter.checkBluetoothAddress(address)) {
                    answer.done(0, null);
                    return;
                }
                saved.edit().putString("calls", address).apply();
                BluetoothDevice speaker = adapter().getRemoteDevice(address);
                boolean started = speaker.getBondState() != BluetoothDevice.BOND_NONE || speaker.createBond();
                answer.done(id, started ? fields : null);
            }));
    }

    boolean pairedForCalls() {
        String address = saved.getString("calls", null);
        return address != null && allowed() && adapter().getRemoteDevice(address).getBondState() == BluetoothDevice.BOND_BONDED;
    }
}
