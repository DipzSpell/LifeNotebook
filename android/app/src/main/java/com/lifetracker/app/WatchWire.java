package com.lifetracker.app;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

/**
 * How the watch writes its messages: EA, the length, what the message is about, its
 * fields, EF. The fields are protobuf: each has a number, and a number or bytes as its
 * value. The same is done for the app's pages in src/lib/watchWire.js.
 */
final class WatchWire {

    private static final int START = 0xEA;
    private static final int END = 0xEF;

    private WatchWire() {}

    static byte[] frame(int id, byte[] fields) {
        int length = fields.length + 2;
        byte[] out = new byte[length + 4];
        out[0] = (byte) START;
        out[1] = (byte) length;
        out[2] = (byte) (length >> 8);
        out[3] = (byte) id;
        out[4] = (byte) (id >> 8);
        System.arraycopy(fields, 0, out, 5, fields.length);
        out[out.length - 1] = (byte) END;
        return out;
    }

    /** The checksum of a file from byte `from` on. The watch counts with all its bits, not only the lower 16. */
    static long check(byte[] file, int from) {
        int sum = 0xffff;
        for (int i = from; i < file.length; i++) {
            int low = sum & 0xffff;
            sum = (low << 8 | low >> 8) ^ (file[i] & 0xff);
            sum ^= (sum & 0xff) >> 4;
            sum ^= (sum & 0xffff) << 12;
            sum ^= (sum & 0xff) << 5;
        }
        return sum & 0xffffffffL;
    }

    static int idOf(byte[] frame) {
        return (frame[3] & 0xff) | (frame[4] & 0xff) << 8;
    }

    static byte[] fieldsOf(byte[] frame) {
        byte[] out = new byte[frame.length - 6];
        System.arraycopy(frame, 5, out, 0, out.length);
        return out;
    }

    /** Puts a message together again that came in pieces. */
    static final class Pieces {

        private static final long TOO_OLD = 3000;
        private final ByteArrayOutputStream parts = new ByteArrayOutputStream();
        private long last;

        /** The whole message once its last piece is in, until then null. */
        byte[] add(byte[] piece, long now) {
            if (piece == null || piece.length == 0) return null;
            if (now - last > TOO_OLD) parts.reset(); // the rest of it never came
            last = now;
            if (parts.size() == 0 && (piece[0] & 0xff) != START) return null;
            parts.write(piece, 0, piece.length);
            byte[] all = parts.toByteArray();
            if (all.length < 3) return null;
            int whole = ((all[1] & 0xff) | (all[2] & 0xff) << 8) + 4;
            if (all.length < whole) return null;
            parts.reset();
            return whole < 6 || all.length != whole || (all[whole - 1] & 0xff) != END ? null : all;
        }
    }

    /** Zero and empty are left out, as the watch expects. */
    static final class Fields {

        private final ByteArrayOutputStream out = new ByteArrayOutputStream();

        Fields put(int field, long value) {
            if (value == 0) return this;
            number((long) field << 3);
            number(value);
            return this;
        }

        /** Cut off after `most` bytes, never in the middle of a letter. */
        Fields put(int field, String value, int most) {
            if (value == null || value.isEmpty()) return this;
            byte[] bytes = value.getBytes(StandardCharsets.UTF_8);
            int length = Math.min(bytes.length, most);
            while (length > 0 && length < bytes.length && (bytes[length] & 0xC0) == 0x80) length--;
            number((long) field << 3 | 2);
            number(length);
            out.write(bytes, 0, length);
            return this;
        }

        private void number(long value) {
            while ((value & ~0x7fL) != 0) {
                out.write((int) (value & 0x7f) | 0x80);
                value >>>= 7;
            }
            out.write((int) value);
        }

        byte[] done() {
            return out.toByteArray();
        }
    }

    static long number(byte[] fields, int wanted) {
        Reader reader = new Reader(fields);
        long found = 0;
        while (reader.next()) if (reader.field == wanted && reader.bytes == null) found = reader.number;
        return found;
    }

    static String text(byte[] fields, int wanted) {
        Reader reader = new Reader(fields);
        String found = "";
        while (reader.next()) if (reader.field == wanted && reader.bytes != null) found = new String(reader.bytes, StandardCharsets.UTF_8);
        return found;
    }

    private static final class Reader {

        private final byte[] in;
        private int at;
        int field;
        long number;
        byte[] bytes;

        Reader(byte[] in) {
            this.in = in;
        }

        /** False at the end, and for anything that makes no sense. */
        boolean next() {
            if (at >= in.length) return false;
            long key = varint();
            field = (int) (key >>> 3);
            bytes = null;
            number = 0;
            int kind = (int) key & 7;
            if (kind == 0) {
                number = varint();
                return at <= in.length;
            }
            long length = kind == 1 ? 8 : kind == 5 ? 4 : kind == 2 ? varint() : -1;
            if (length < 0 || length > in.length - at) return false;
            bytes = new byte[(int) length];
            System.arraycopy(in, at, bytes, 0, bytes.length);
            at += bytes.length;
            return true;
        }

        private long varint() {
            long value = 0;
            for (int shift = 0; shift < 64; shift += 7) {
                if (at >= in.length) {
                    at = in.length + 1;
                    return 0;
                }
                byte one = in[at++];
                value |= (long) (one & 0x7f) << shift;
                if (one >= 0) return value;
            }
            return value;
        }
    }
}
