using System;
using System.Runtime.InteropServices;

static class Power
{
    [DllImport("powrprof.dll")] static extern uint PowerGetActiveScheme(IntPtr root, out IntPtr scheme);
    [DllImport("powrprof.dll")] static extern uint PowerSetActiveScheme(IntPtr root, IntPtr scheme);
    [DllImport("powrprof.dll")] static extern uint PowerReadACValueIndex(IntPtr root, IntPtr scheme, ref Guid group, ref Guid setting, out uint value);
    [DllImport("powrprof.dll")] static extern uint PowerWriteACValueIndex(IntPtr root, IntPtr scheme, ref Guid group, ref Guid setting, uint value);
    [DllImport("powrprof.dll")] static extern uint PowerReadDCValueIndex(IntPtr root, IntPtr scheme, ref Guid group, ref Guid setting, out uint value);
    [DllImport("powrprof.dll")] static extern uint PowerWriteDCValueIndex(IntPtr root, IntPtr scheme, ref Guid group, ref Guid setting, uint value);
    [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr memory);
    [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint state);
    [DllImport("kernel32.dll")] static extern bool GetSystemPowerStatus(out Status status);

    [StructLayout(LayoutKind.Sequential)]
    struct Status
    {
        public byte Plugged, Charge, Percent, Saver;
        public int Left, Full;
    }

    const uint CONTINUOUS = 0x80000000, SYSTEM = 1;

    static Guid buttons = new Guid("4f971e89-eebd-4455-a8de-9e59040e7347");
    static Guid lid = new Guid("5ca83367-6e45-459f-a27b-476b1d01c936");
    static readonly object Gate = new object();
    static uint[] before;
    static volatile bool staying;
    static bool holding;

    static bool Lid(Func<uint, uint, uint[]> next)
    {
        IntPtr scheme;
        if (PowerGetActiveScheme(IntPtr.Zero, out scheme) != 0) return false;
        try
        {
            uint plugged, battery;
            if (PowerReadACValueIndex(IntPtr.Zero, scheme, ref buttons, ref lid, out plugged) != 0) return false;
            if (PowerReadDCValueIndex(IntPtr.Zero, scheme, ref buttons, ref lid, out battery) != 0) return false;
            var value = next(plugged, battery);
            if (value[0] == plugged && value[1] == battery) return true;
            return PowerWriteACValueIndex(IntPtr.Zero, scheme, ref buttons, ref lid, value[0]) == 0
                && PowerWriteDCValueIndex(IntPtr.Zero, scheme, ref buttons, ref lid, value[1]) == 0
                && PowerSetActiveScheme(IntPtr.Zero, scheme) == 0;
        }
        finally { LocalFree(scheme); }
    }

    static void Say(uint[] was)
    {
        Console.WriteLine("{\"t\":\"lid\",\"was\":" + (was == null ? "null" : "[" + was[0] + "," + was[1] + "]") + "}");
    }

    /** Windows ties this to the thread that asks, so only the main loop may call it. */
    public static void Hold()
    {
        Status status;
        var hold = staying && GetSystemPowerStatus(out status) && status.Plugged == 1;
        if (hold != holding && SetThreadExecutionState(hold ? CONTINUOUS | SYSTEM : CONTINUOUS) != 0) holding = hold;
    }

    /** Stays on while plugged in, or puts it back. */
    public static void Stay(bool on)
    {
        staying = on;
        lock (Gate)
        {
            if (!on)
            {
                if (before == null || !Lid((plugged, battery) => before)) return;
                before = null;
                Say(null);
                return;
            }
            Lid((plugged, battery) =>
            {
                if (before == null)
                {
                    before = new[] { plugged, battery };
                    // Said before it is changed, so that Tactless can undo it even after a power cut.
                    Say(before);
                }
                return new uint[] { 0, before[1] };
            });
        }
    }

    public static void Repair(uint[] was)
    {
        lock (Gate) if (before == null && Lid((plugged, battery) => was)) Say(null);
    }
}
