using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Linq;
using System.Management;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32;

class UsbDevice
{
    public string Name;
    public string Kind;
}

/** What is plugged into this PC. It only asks Windows and changes nothing. */
static class Ports
{
    [StructLayout(LayoutKind.Sequential)] struct Interface { public int Size; public Guid Class; public int Flags; public IntPtr Reserved; }
    [StructLayout(LayoutKind.Sequential)] struct Device { public int Size; public Guid Class; public int Id; public IntPtr Reserved; }
    [StructLayout(LayoutKind.Sequential)] struct Key { public Guid Group; public int Id; }

    [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr SetupDiGetClassDevs(ref Guid kind, string bus, IntPtr parent, uint flags);
    [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr SetupDiGetClassDevs(IntPtr kind, string bus, IntPtr parent, uint flags);
    [DllImport("setupapi.dll")] static extern bool SetupDiDestroyDeviceInfoList(IntPtr set);
    [DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiEnumDeviceInterfaces(IntPtr set, IntPtr device, ref Guid kind, uint index, ref Interface found);
    [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool SetupDiGetDeviceInterfaceDetail(IntPtr set, ref Interface found, IntPtr detail, int size, out int needed, IntPtr device);
    [DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiEnumDeviceInfo(IntPtr set, uint index, ref Device device);
    [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool SetupDiGetDeviceProperty(IntPtr set, ref Device device, ref Key key, out int type, byte[] value, int size, out int needed, uint flags);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateFile(string name, uint access, uint share, IntPtr security, uint create, uint flags, IntPtr template);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool DeviceIoControl(IntPtr device, uint code, byte[] input, int inputSize, byte[] output, int outputSize, out int got, IntPtr wait);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint flags, out int paths, out int modes);
    [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint flags, ref int paths, byte[] path, ref int modes, byte[] mode, IntPtr topology);
    [DllImport("user32.dll")] static extern int DisplayConfigGetDeviceInfo(byte[] request);

    const string BATTERIES = "72631e54-78A4-11d0-bcf7-00aa00b7b32a";
    const string HUBS = "f18a0e88-c30c-11d0-8815-00a0c906bed8";
    static readonly Guid Names = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0");
    static readonly Guid Reported = new Guid("540b947e-8b40-45bc-a8a2-6a0b894cbda2");
    static string wired;

    public static string Read()
    {
        var parts = new[]
        {
            "\"battery\":" + Try(Battery, "null"),
            "\"usb\":[" + Try(Usb, "") + "]",
            "\"screens\":[" + Try(Screens, "") + "]",
            "\"audio\":" + Try(Audio, "null"),
            "\"cable\":" + Try(Cable, "null")
        };
        return "{\"t\":\"ports\"," + string.Join(",", parts) + "}";
    }

    static string Try(Func<string> read, string otherwise)
    {
        try { return read(); }
        catch (Exception e) { Console.Error.WriteLine(e.Message); return otherwise; }
    }

    static List<string> Paths(string kind)
    {
        var id = new Guid(kind);
        var found = new List<string>();
        var set = SetupDiGetClassDevs(ref id, null, IntPtr.Zero, 0x12);
        try
        {
            for (uint i = 0; ; i++)
            {
                var one = new Interface();
                one.Size = Marshal.SizeOf(one);
                if (!SetupDiEnumDeviceInterfaces(set, IntPtr.Zero, ref id, i, ref one)) return found;
                int needed;
                SetupDiGetDeviceInterfaceDetail(set, ref one, IntPtr.Zero, 0, out needed, IntPtr.Zero);
                var detail = Marshal.AllocHGlobal(needed);
                Marshal.WriteInt32(detail, 8);
                if (SetupDiGetDeviceInterfaceDetail(set, ref one, detail, needed, out needed, IntPtr.Zero)) found.Add(Marshal.PtrToStringUni(IntPtr.Add(detail, 4)));
                Marshal.FreeHGlobal(detail);
            }
        }
        finally { SetupDiDestroyDeviceInfoList(set); }
    }

    static T Open<T>(string path, uint access, Func<IntPtr, T> use)
    {
        var device = CreateFile(path, access, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
        if (device == new IntPtr(-1)) throw new Win32Exception();
        try { return use(device); }
        finally { CloseHandle(device); }
    }

    static byte[] Ask(IntPtr device, uint code, byte[] input, int size)
    {
        var output = new byte[size];
        int got;
        if (!DeviceIoControl(device, code, input, input.Length, output, size, out got, IntPtr.Zero)) throw new Win32Exception();
        return output;
    }

    static string Battery()
    {
        foreach (var path in Paths(BATTERIES))
        {
            try
            {
                return Open(path, 0xC0000000, device =>
                {
                    var tag = Ask(device, 0x294040, new byte[4], 4);
                    var question = new byte[12];
                    tag.CopyTo(question, 0);
                    var info = Ask(device, 0x294044, question, 36);
                    var wait = new byte[20];
                    tag.CopyTo(wait, 0);
                    var status = Ask(device, 0x29404C, wait, 16);
                    var state = BitConverter.ToInt32(status, 0);
                    var rate = BitConverter.ToInt32(status, 12);
                    // Windows uses this number for "unknown".
                    var watts = rate == int.MinValue ? "null" : Math.Abs((long)rate).ToString();
                    return "{\"plugged\":" + Helper.Json((state & 1) != 0) + ",\"charging\":" + Helper.Json((state & 4) != 0)
                        + ",\"left\":" + BitConverter.ToInt32(status, 4) + ",\"full\":" + BitConverter.ToInt32(info, 16) + ",\"designed\":" + BitConverter.ToInt32(info, 12)
                        + ",\"rate\":" + watts + ",\"volts\":" + BitConverter.ToInt32(status, 8) + "}";
                });
            }
            // A slot without a battery in it.
            catch (Win32Exception) { }
        }
        return "null";
    }

    static string Text(IntPtr set, Device device, Guid group, int id)
    {
        var key = new Key { Group = group, Id = id };
        int type, needed;
        var value = new byte[1024];
        if (!SetupDiGetDeviceProperty(set, ref device, ref key, out type, value, value.Length, out needed, 0)) return null;
        return Encoding.Unicode.GetString(value, 0, Math.Max(0, needed - 2));
    }

    /** By driver key, which is the one thing a USB port also knows about its device. */
    static Dictionary<string, UsbDevice> Devices()
    {
        var found = new Dictionary<string, UsbDevice>(StringComparer.OrdinalIgnoreCase);
        var set = SetupDiGetClassDevs(IntPtr.Zero, "USB", IntPtr.Zero, 0x6);
        try
        {
            for (uint i = 0; ; i++)
            {
                var one = new Device();
                one.Size = Marshal.SizeOf(one);
                if (!SetupDiEnumDeviceInfo(set, i, ref one)) return found;
                var driver = Text(set, one, Names, 11);
                if (driver == null) continue;
                var name = Text(set, one, Reported, 4) ?? Text(set, one, Names, 14) ?? Text(set, one, Names, 2);
                found[driver] = new UsbDevice { Name = (name ?? "").Trim(), Kind = Text(set, one, Names, 9) ?? "" };
            }
        }
        finally { SetupDiDestroyDeviceInfoList(set); }
    }

    static string Usb()
    {
        var devices = Devices();
        return string.Join(",", Paths(HUBS).Where(path => path.IndexOf("root_hub", StringComparison.OrdinalIgnoreCase) >= 0)
            .SelectMany(path => Open(path, 0x40000000, hub => Hub(hub, path, devices))));
    }

    static List<string> Hub(IntPtr hub, string path, Dictionary<string, UsbDevice> devices)
    {
        var found = new List<string>();
        var done = new HashSet<int>();
        var count = Ask(hub, 0x220408, new byte[76], 76)[6];
        for (var i = 1; i <= count; i++)
        {
            if (done.Contains(i)) continue;
            var question = new byte[18];
            question[0] = (byte)i;
            question[4] = 18;
            var facts = Ask(hub, 0x220458, question, 18);
            var flags = BitConverter.ToInt32(facts, 8);
            if ((flags & 1) == 0) continue;
            // One hole in the case is two ports to Windows: a slow one and a fast one.
            int partner = BitConverter.ToUInt16(facts, 14);
            done.Add(partner);
            var device = Plugged(hub, i, devices) ?? (partner > 0 && partner <= count ? Plugged(hub, partner, devices) : null);
            found.Add("{\"id\":" + Helper.Json(path + ":" + i) + ",\"c\":" + Helper.Json((flags & 8) != 0) + ",\"device\":" + (device ?? "null") + "}");
        }
        return found;
    }

    static string Plugged(IntPtr hub, int port, Dictionary<string, UsbDevice> devices)
    {
        var question = new byte[35];
        question[0] = (byte)port;
        var state = Ask(hub, 0x220448, question, 35);
        if (BitConverter.ToInt32(state, 31) != 1) return null;

        var driver = "";
        try
        {
            var name = new byte[520];
            name[0] = (byte)port;
            driver = Encoding.Unicode.GetString(Ask(hub, 0x220420, name, 520), 8, 512).Split('\0')[0];
        }
        catch (Win32Exception) { }
        UsbDevice device;
        devices.TryGetValue(driver, out device);

        var speed = (int)state[23];
        try
        {
            var faster = new byte[16];
            faster[0] = (byte)port;
            faster[4] = 16;
            faster[8] = 7;
            var flags = BitConverter.ToInt32(Ask(hub, 0x22045C, faster, 16), 12);
            if ((flags & 4) != 0) speed = 4;
            else if ((flags & 1) != 0) speed = 3;
        }
        catch (Win32Exception) { }
        return "{\"name\":" + Helper.Json(device == null ? "" : device.Name) + ",\"kind\":" + Helper.Json(device == null ? "" : device.Kind)
            + ",\"speed\":" + speed + ",\"hub\":" + Helper.Json(state[24] != 0) + "}";
    }

    static string Screens()
    {
        int paths, modes;
        if (GetDisplayConfigBufferSizes(2, out paths, out modes) != 0) return "";
        var path = new byte[paths * 72];
        var mode = new byte[modes * 64];
        if (QueryDisplayConfig(2, ref paths, path, ref modes, mode, IntPtr.Zero) != 0) return "";
        var found = new List<string>();
        for (var at = 0; at < paths * 72; at += 72)
        {
            var output = BitConverter.ToUInt32(path, at + 36);
            // The laptop's own screen: internal, or one of the two built-in cable types.
            if (output == 0x80000000 || output == 11 || output == 13 || output == 6) continue;
            var question = new byte[420];
            question[0] = 2;
            BitConverter.GetBytes(420).CopyTo(question, 4);
            Array.Copy(path, at + 20, question, 8, 12);
            var name = DisplayConfigGetDeviceInfo(question) == 0 ? Encoding.Unicode.GetString(question, 36, 128).Split('\0')[0] : "";
            var source = BitConverter.ToInt32(path, at + 12);
            var size = source >= 0 && source < modes ? source * 64 + 16 : -1;
            var per = BitConverter.ToUInt32(path, at + 52);
            found.Add("{\"name\":" + Helper.Json(name) + ",\"output\":" + output
                + ",\"width\":" + (size < 0 ? 0 : BitConverter.ToInt32(mode, size)) + ",\"height\":" + (size < 0 ? 0 : BitConverter.ToInt32(mode, size + 4))
                + ",\"hertz\":" + (per == 0 ? 0 : (int)Math.Round((double)BitConverter.ToUInt32(path, at + 48) / per)) + "}");
        }
        return string.Join(",", found);
    }

    /** Null when Windows does not say whether something is in the jack. */
    static string Audio()
    {
        const string list = "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\MMDevices\\Audio\\Render";
        var jack = false;
        using (var root = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64).OpenSubKey(list))
        {
            if (root == null) return "null";
            foreach (var id in root.GetSubKeyNames())
                using (var one = root.OpenSubKey(id))
                using (var facts = root.OpenSubKey(id + "\\Properties"))
                {
                    if (one == null || facts == null) continue;
                    var bus = facts.GetValue("{a45c254e-df1c-4efd-8020-67d146a850e0},24") as string;
                    var shape = facts.GetValue("{1da5d803-d492-4edd-8c23-e0c0ffee7f0e},0") as int?;
                    if (bus != "HDAUDIO" || (shape != 3 && shape != 5)) continue;
                    jack = true;
                    if ((int)one.GetValue("DeviceState", 0) == 1) return "{\"plugged\":true}";
                }
        }
        return jack ? "{\"plugged\":false}" : "null";
    }

    static string Cable()
    {
        if (wired == null)
            using (var cards = new ManagementObjectSearcher("SELECT GUID, PNPDeviceID FROM Win32_NetworkAdapter WHERE PhysicalAdapter = TRUE AND AdapterTypeID = 0"))
                wired = cards.Get().Cast<ManagementBaseObject>()
                    .Where(card => ((string)card["PNPDeviceID"] ?? "").StartsWith("PCI\\"))
                    .Select(card => (string)card["GUID"])
                    .FirstOrDefault(id => NetworkInterface.GetAllNetworkInterfaces().Any(one => one.Id == id && one.NetworkInterfaceType == NetworkInterfaceType.Ethernet)) ?? "";
        if (wired == "") return "null";
        var port = NetworkInterface.GetAllNetworkInterfaces().FirstOrDefault(one => one.Id == wired);
        if (port == null) return "null";
        var on = port.OperationalStatus == OperationalStatus.Up;
        return "{\"plugged\":" + Helper.Json(on) + ",\"speed\":" + (on ? port.Speed : 0) + "}";
    }
}
