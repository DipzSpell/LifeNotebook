package com.lifetracker.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.Intent;
import android.location.LocationManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.activity.result.ActivityResult;
import androidx.core.location.LocationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayDeque;
import java.util.UUID;

/**
 * Live heart rate straight from a watch or band. Android's web view has no
 * Bluetooth of its own. Used by src/lib/band.js.
 *
 * Reads the standard Bluetooth heart rate service. Steps and sleep have no
 * standard: every brand hides them in its own way, so those come through
 * Health Connect (src/lib/healthConnectService.js). What a watch says about itself
 * goes out as an "about" event, which src/lib/bandData.js turns into its kind.
 *
 * Everything below runs on the main thread.
 */
@SuppressLint("MissingPermission") // asked for in scan(), checked in connect()
@CapacitorPlugin(
    name = "Band",
    permissions = {
        @Permission(alias = "nearby", strings = { Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT }),
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION })
    }
)
public class BandPlugin extends Plugin {

    private static final long SCAN_TIME = 15_000;
    private static final long CONNECT_TIME = 20_000;
    private static final long ABOUT_TIME = 6_000;
    private static final UUID HEART_SERVICE = standard("180d");
    private static final UUID HEART_RATE = standard("2a37");
    private static final UUID BATTERY_SERVICE = standard("180f");
    private static final UUID BATTERY_LEVEL = standard("2a19");
    private static final UUID INFO_SERVICE = standard("180a");
    // Not the serial number: nobody needs it, and it points to one person's watch
    private static final String[][] INFO = { { "maker", "2a29" }, { "model", "2a24" }, { "firmware", "2a26" }, { "software", "2a28" } };
    private static final UUID FASTRACK_SERVICE = standard("8800");
    private static final UUID NOTIFY_SWITCH = standard("2902");

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable scanEnd = this::endScan;
    private final Runnable tooSlow = () -> fail();
    private final Runnable aboutEnd = this::endAbout;
    private final ArrayDeque<BluetoothGattCharacteristic> toRead = new ArrayDeque<>();
    private JSObject about; // while it is being collected
    private boolean scanning;
    private BluetoothGatt gatt;
    private String wanted; // stays set while the app is in the background
    private boolean everConnected;
    private int tries;

    private static UUID standard(String code) {
        return UUID.fromString("0000" + code + "-0000-1000-8000-00805f9b34fb");
    }

    private BluetoothManager manager() {
        return (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
    }

    private BluetoothAdapter adapter() {
        return manager() == null ? null : manager().getAdapter();
    }

    /** Before Android 12, looking for Bluetooth devices counted as using the location. */
    private static String permission() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? "nearby" : "location";
    }

    private boolean allowed() {
        return getPermissionState(permission()) == PermissionState.GRANTED;
    }

    // ── Looking for watches ─────────────────────────────────────────────

    /** Sends a "found" event for each device, then "scanEnd". */
    @PluginMethod
    public void scan(PluginCall call) {
        if (adapter() == null) call.reject("This phone has no Bluetooth.");
        else if (!allowed()) requestPermissionForAlias(permission(), call, "permissionAnswered");
        else if (!adapter().isEnabled()) startActivityForResult(call, new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), "bluetoothAnswered");
        else main.post(() -> startScan(call));
    }

    @PermissionCallback
    private void permissionAnswered(PluginCall call) {
        if (allowed()) scan(call);
        else call.reject(permission().equals("nearby")
            ? "LNbook may not look for watches. Allow “Nearby devices” for LNbook in your phone’s settings."
            : "LNbook may not look for watches. This Android version needs the location permission for it. Allow it in your phone’s settings.");
    }

    @ActivityCallback
    private void bluetoothAnswered(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_OK) scan(call);
        else call.reject("Turn on Bluetooth, then try again.");
    }

    private void startScan(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S
            && !LocationManagerCompat.isLocationEnabled((LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE))) {
            call.reject("Turn on your phone’s location, then try again. This Android version finds no Bluetooth devices without it.");
            return;
        }
        BluetoothLeScanner scanner = adapter().getBluetoothLeScanner();
        if (scanner == null) {
            call.reject("Turn on Bluetooth, then try again.");
            return;
        }
        endScan();
        // A watch that is already connected to its own app is silent, so a scan alone misses it
        for (BluetoothDevice device : manager().getConnectedDevices(BluetoothProfile.GATT)) found(device, null, true);
        for (BluetoothDevice device : adapter().getBondedDevices()) {
            if (device.getType() != BluetoothDevice.DEVICE_TYPE_CLASSIC) found(device, null, true);
        }
        scanning = true;
        scanner.startScan(null, new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), scanResults);
        main.postDelayed(scanEnd, SCAN_TIME);
        call.resolve();
    }

    private final ScanCallback scanResults = new ScanCallback() {
        @Override
        public void onScanResult(int type, ScanResult result) {
            String name = result.getScanRecord() == null ? null : result.getScanRecord().getDeviceName();
            found(result.getDevice(), name, false);
        }

        @Override
        public void onScanFailed(int error) {
            main.post(BandPlugin.this::endScan);
        }
    };

    private void found(BluetoothDevice device, String name, boolean known) {
        if (name == null) name = device.getName();
        if (name == null || name.trim().isEmpty()) return; // beacons, TVs and other things nobody can recognise
        notifyListeners("found", new JSObject().put("id", device.getAddress()).put("name", name.trim()).put("known", known));
    }

    private void endScan() {
        main.removeCallbacks(scanEnd);
        if (!scanning) return;
        scanning = false;
        BluetoothLeScanner scanner = adapter().getBluetoothLeScanner(); // null once Bluetooth is off
        if (scanner != null && allowed()) scanner.stopScan(scanResults);
        notifyListeners("scanEnd", new JSObject());
    }

    @PluginMethod
    public void stopScan(PluginCall call) {
        main.post(() -> {
            endScan();
            call.resolve();
        });
    }

    // ── The connection ──────────────────────────────────────────────────

    /**
     * "quietly" waits until the watch is near, for as long as it takes, and never
     * asks anything. Answers come as "state" events: waiting, connected, noHeart, failed,
     * and "direct" for a watch that WatchLink can give everything of.
     */
    @PluginMethod
    public void connect(PluginCall call) {
        String id = call.getString("id", "");
        boolean quietly = Boolean.TRUE.equals(call.getBoolean("quietly", false));
        if (adapter() == null || !allowed() || !BluetoothAdapter.checkBluetoothAddress(id)) {
            call.reject("This watch can’t be reached. Search for it again.");
            return;
        }
        main.post(() -> {
            endScan();
            close();
            wanted = id;
            tries = 0;
            everConnected = quietly;
            open(quietly);
            call.resolve();
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        main.post(() -> {
            wanted = null;
            close();
            call.resolve();
        });
    }

    private void open(boolean quietly) {
        if (!adapter().isEnabled()) {
            state("waiting");
            return;
        }
        gatt = device(wanted)
            .connectGatt(getContext(), quietly, events, BluetoothDevice.TRANSPORT_LE, BluetoothDevice.PHY_LE_1M_MASK, main);
        if (gatt == null) fail();
        else if (quietly) state("waiting");
        else main.postDelayed(tooSlow, CONNECT_TIME);
    }

    /** After a restart the phone has forgotten what kind of address it is; one starting with C to F is "random" on most watches. */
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
        main.removeCallbacks(aboutEnd);
        toRead.clear();
        about = null;
        if (gatt == null) return;
        BluetoothGatt old = gatt;
        gatt = null;
        old.disconnect();
        old.close();
    }

    private void fail() {
        wanted = null;
        close();
        state("failed");
    }

    private void state(String state) {
        notifyListeners("state", new JSObject().put("state", state));
    }

    private final BluetoothGattCallback events = new BluetoothGattCallback() {
        @Override
        public void onConnectionStateChange(BluetoothGatt from, int status, int now) {
            if (from != gatt) return;
            if (now == BluetoothProfile.STATE_CONNECTED) {
                from.discoverServices();
            } else if (now == BluetoothProfile.STATE_DISCONNECTED) {
                if (wanted == null) { // went away while it was telling about itself
                    endAbout();
                    return;
                }
                close();
                if (everConnected) open(true); // out of reach: Android connects again when it is back
                else if (tries++ == 0) open(false); // the first try often fails for no reason
                else fail();
            }
        }

        @Override
        public void onServicesDiscovered(BluetoothGatt from, int status) {
            if (from != gatt) return;
            main.removeCallbacks(tooSlow);
            if (from.getService(FASTRACK_SERVICE) != null) {
                wanted = null;
                close();
                state("direct");
                return;
            }
            BluetoothGattCharacteristic heart = find(from, HEART_SERVICE, HEART_RATE);
            BluetoothGattDescriptor notify = heart == null ? null : heart.getDescriptor(NOTIFY_SWITCH);
            startAbout(from);
            if (notify == null) {
                wanted = null;
                readNext();
                return;
            }
            everConnected = true;
            from.setCharacteristicNotification(heart, true);
            notify.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
            from.writeDescriptor(notify);
            state("connected");
        }

        // Bluetooth does one thing at a time: the battery comes after the heart rate is on
        @Override
        public void onDescriptorWrite(BluetoothGatt from, BluetoothGattDescriptor descriptor, int status) {
            if (from == gatt) readNext();
        }

        @Override
        public void onCharacteristicRead(BluetoothGatt from, BluetoothGattCharacteristic read, int status) {
            if (from != gatt) return;
            if (status == BluetoothGatt.GATT_SUCCESS) {
                if (BATTERY_LEVEL.equals(read.getUuid())) {
                    Integer percent = read.getIntValue(BluetoothGattCharacteristic.FORMAT_UINT8, 0);
                    if (percent != null) notifyListeners("battery", new JSObject().put("percent", percent));
                } else if (about != null) {
                    String text = read.getStringValue(0);
                    for (String[] info : INFO) {
                        if (text != null && standard(info[1]).equals(read.getUuid())) about.put(info[0], text.replace("\0", "").trim());
                    }
                }
            }
            readNext();
        }

        @Override
        public void onCharacteristicChanged(BluetoothGatt from, BluetoothGattCharacteristic changed) {
            if (from != gatt || !HEART_RATE.equals(changed.getUuid())) return;
            int bpm = heartRate(changed.getValue());
            if (bpm > 0) notifyListeners("heart", new JSObject().put("bpm", bpm));
        }
    };

    // ── What the watch says about itself ────────────────────────────────

    private void startAbout(BluetoothGatt from) {
        JSArray services = new JSArray();
        for (BluetoothGattService service : from.getServices()) services.put(service.getUuid().toString());
        about = new JSObject().put("services", services);
        toRead.clear();
        BluetoothGattCharacteristic battery = find(from, BATTERY_SERVICE, BATTERY_LEVEL);
        if (battery != null) toRead.add(battery);
        for (String[] info : INFO) {
            BluetoothGattCharacteristic one = find(from, INFO_SERVICE, standard(info[1]));
            if (one != null) toRead.add(one);
        }
        main.postDelayed(aboutEnd, ABOUT_TIME); // some watches never answer
    }

    private void readNext() {
        if (about == null) return;
        BluetoothGattCharacteristic next;
        while ((next = toRead.poll()) != null) {
            if (gatt.readCharacteristic(next)) return; // goes on in onCharacteristicRead
        }
        endAbout();
    }

    private void endAbout() {
        if (about == null) return;
        main.removeCallbacks(aboutEnd);
        notifyListeners("about", about);
        about = null;
        toRead.clear();
        if (wanted != null) return;
        // No heart rate: let go of it, so that the watch's own app can have it
        close();
        state("noHeart");
    }

    private static BluetoothGattCharacteristic find(BluetoothGatt from, UUID service, UUID value) {
        BluetoothGattService found = from.getService(service);
        return found == null ? null : found.getCharacteristic(value);
    }

    /** 0 when the watch isn't on a wrist. Same rules as heartRate() in src/lib/bandData.js. */
    static int heartRate(byte[] data) {
        if (data == null || data.length < 2) return 0;
        int flags = data[0];
        if ((flags & 6) == 4) return 0; // knows about skin contact, and has none
        if ((flags & 1) == 0) return data[1] & 0xff;
        return data.length < 3 ? 0 : (data[1] & 0xff) | (data[2] & 0xff) << 8;
    }

    // ── In the background nobody looks at it, and it would drain the watch ──

    @Override
    protected void handleOnStop() {
        endScan();
        if (wanted == null) endAbout();
        close();
    }

    @Override
    protected void handleOnStart() {
        if (wanted == null || gatt != null || adapter() == null || !allowed()) return;
        everConnected = true;
        open(true);
    }

    @Override
    protected void handleOnDestroy() {
        endScan();
        wanted = null;
        close();
    }
}
