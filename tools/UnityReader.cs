// Lee los MonoBehaviour de un build Unity (Mono) sin typetrees.
// La disposicion de campos sale de los metadatos de los DLL (carga ReflectionOnly: no se ejecuta nada).
// Compatible con C# 5 (Add-Type de Windows PowerShell).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;

public class UObj { public long PathId; public long Start; public int Size; public int ClassId; public int ScriptIdx; }

public class SerializedFile
{
    public string Name; public byte[] D; public List<UObj> Objs = new List<UObj>();
    public List<string> Externals = new List<string>();
    int p;
    uint BE32() { uint v = (uint)(D[p] << 24 | D[p + 1] << 16 | D[p + 2] << 8 | D[p + 3]); p += 4; return v; }
    long BE64() { long h = BE32(); long l = BE32(); return h << 32 | l; }
    int I32() { int v = BitConverter.ToInt32(D, p); p += 4; return v; }
    long I64() { long v = BitConverter.ToInt64(D, p); p += 8; return v; }
    string CStr() { int s = p; while (D[p] != 0) p++; string r = Encoding.UTF8.GetString(D, s, p - s); p++; return r; }

    public SerializedFile(string path)
    {
        Name = Path.GetFileName(path); D = File.ReadAllBytes(path);
        BE32(); BE32(); uint ver = BE32(); BE32(); p += 4;
        if (ver < 22) throw new Exception("Version no soportada " + ver);
        BE32(); BE64(); long dataOff = BE64(); BE64();
        CStr(); I32(); bool tt = D[p++] != 0;
        if (tt) throw new Exception("Se esperaba un archivo sin typetrees");
        int nt = I32(); var cls = new int[nt]; var sidx = new int[nt];
        for (int i = 0; i < nt; i++)
        {
            cls[i] = I32(); p++; sidx[i] = BitConverter.ToInt16(D, p); p += 2;
            if (cls[i] == 114) p += 16;
            p += 16;
        }
        int no = I32();
        for (int i = 0; i < no; i++)
        {
            p = (p + 3) & ~3;
            var o = new UObj(); o.PathId = I64(); o.Start = I64() + dataOff; o.Size = I32();
            int t = I32(); o.ClassId = cls[t]; o.ScriptIdx = sidx[t]; Objs.Add(o);
        }
        int ns = I32();
        for (int i = 0; i < ns; i++) { I32(); p = (p + 3) & ~3; I64(); }
        int ne = I32();
        for (int i = 0; i < ne; i++) { CStr(); p += 16; I32(); Externals.Add(CStr()); }
    }
}

public class UnityReader
{
    readonly string dir; readonly string managed;
    readonly Dictionary<string, SerializedFile> files = new Dictionary<string, SerializedFile>(StringComparer.OrdinalIgnoreCase);
    readonly Dictionary<string, string[]> scripts = new Dictionary<string, string[]>();
    readonly Dictionary<Type, List<FieldInfo>> layout = new Dictionary<Type, List<FieldInfo>>();
    readonly Dictionary<string, Assembly> asms = new Dictionary<string, Assembly>(StringComparer.OrdinalIgnoreCase);
    public readonly SortedDictionary<string, SortedDictionary<long, string>> Enums = new SortedDictionary<string, SortedDictionary<long, string>>();
    byte[] D; int p; int end;

    public UnityReader(string dataDir)
    {
        dir = dataDir; managed = Path.Combine(dir, "Managed");
        AppDomain.CurrentDomain.ReflectionOnlyAssemblyResolve += delegate(object s, ResolveEventArgs e) { return Load(new AssemblyName(e.Name).Name); };
    }

    Assembly Load(string name)
    {
        if (name.EndsWith(".dll")) name = name.Substring(0, name.Length - 4);
        Assembly a; if (asms.TryGetValue(name, out a)) return a;
        string f = Path.Combine(managed, name + ".dll");
        bool framework = name == "mscorlib" || name == "netstandard" || name.StartsWith("System");
        try { a = framework ? Assembly.ReflectionOnlyLoad(FrameworkName(name)) : Assembly.ReflectionOnlyLoadFrom(f); }
        catch (Exception) { a = File.Exists(f) ? Assembly.ReflectionOnlyLoadFrom(f) : null; }
        asms[name] = a; return a;
    }
    static string FrameworkName(string n)
    {
        if (n == "netstandard") return "netstandard, Version=2.0.0.0, Culture=neutral, PublicKeyToken=cc7b13ffcd2ddd51";
        return n + ", Version=4.0.0.0, Culture=neutral, PublicKeyToken=b77a5c561934e089";
    }

    public SerializedFile Open(string name)
    {
        name = Path.GetFileName(name);
        SerializedFile f; if (files.TryGetValue(name, out f)) return f;
        string path = Path.Combine(dir, name);
        f = File.Exists(path) ? new SerializedFile(path) : null;
        files[name] = f; return f;
    }

    int I32() { Need(4); int v = BitConverter.ToInt32(D, p); p += 4; return v; }
    long I64() { Need(8); long v = BitConverter.ToInt64(D, p); p += 8; return v; }
    void Align() { p = (p + 3) & ~3; }
    void Need(int n) { if (n < 0 || p + n > end) throw new Exception("Lectura fuera del objeto"); }
    string Str() { int n = I32(); Need(n); string s = Encoding.UTF8.GetString(D, p, n); p += n; Align(); return s; }

    // {clase, namespace, ensamblado}
    string[] Script(SerializedFile f, int fileId, long pathId)
    {
        SerializedFile t = fileId == 0 ? f : Open(f.Externals[fileId - 1]);
        if (t == null) return null;
        string key = t.Name + ":" + pathId; string[] r;
        if (scripts.TryGetValue(key, out r)) return r;
        UObj o = t.Objs.FirstOrDefault(x => x.PathId == pathId);
        if (o != null && o.ClassId == 115)
        {
            byte[] sd = D; int sp = p, se = end;
            D = t.D; p = (int)o.Start; end = p + o.Size;
            Str(); I32(); p += 16; string c = Str(), n = Str(), a = Str();
            r = new[] { c, n, a }; D = sd; p = sp; end = se;
        }
        scripts[key] = r; return r;
    }

    string[] Header(SerializedFile f, UObj o, out string name)
    {
        D = f.D; p = (int)o.Start; end = p + o.Size;
        I32(); I64(); Need(1); p++; Align();
        int fid = I32(); long pid = I64(); name = Str();
        return Script(f, fid, pid);
    }

    public string Census(string file)
    {
        var f = Open(file); var c = new Dictionary<string, int[]>();
        foreach (var o in f.Objs.Where(x => x.ClassId == 114))
        {
            string n; var s = Header(f, o, out n); string k = s == null ? "?" : s[2] + " :: " + s[1] + "." + s[0];
            if (!c.ContainsKey(k)) c[k] = new int[2]; c[k][0]++; c[k][1] += o.Size;
        }
        return string.Join("\n", c.OrderByDescending(x => x.Value[0]).Select(x => x.Value[0] + " obj, " + x.Value[1] + " B  " + x.Key));
    }

    static bool IsUnityObject(Type t) { for (; t != null; t = t.BaseType) if (t.FullName == "UnityEngine.Object") return true; return false; }
    static bool HasAttr(FieldInfo f, string n) { return CustomAttributeData.GetCustomAttributes(f).Any(a => a.Constructor.DeclaringType.Name == n); }
    static Type Elem(Type t)
    {
        if (t.IsArray) return t.GetArrayRank() == 1 ? t.GetElementType() : null;
        if (t.IsGenericType && t.GetGenericTypeDefinition().FullName == "System.Collections.Generic.List`1") return t.GetGenericArguments()[0];
        return null;
    }
    static bool Ok(Type t)
    {
        if (t.IsPrimitive) return t.FullName != "System.IntPtr" && t.FullName != "System.UIntPtr";
        if (t.IsEnum || t.FullName == "System.String" || IsUnityObject(t)) return true;
        if (t.IsInterface || t.IsAbstract || t.IsGenericParameter) return false;
        if (t.Assembly.GetName().Name == "mscorlib" || (t.FullName ?? "").StartsWith("System.")) return false;
        if ((t.Namespace ?? "").StartsWith("UnityEngine") && t.IsValueType) return true;
        return (t.Attributes & TypeAttributes.Serializable) != 0;
    }

    List<FieldInfo> Fields(Type t)
    {
        List<FieldInfo> l; if (layout.TryGetValue(t, out l)) return l;
        l = new List<FieldInfo>(); var chain = new List<Type>();
        for (Type b = t; b != null && b.FullName != "System.Object" && b.FullName != "System.ValueType" && b.Namespace != "UnityEngine"; b = b.BaseType) chain.Insert(0, b);
        if (chain.Count == 0) chain.Add(t);
        foreach (Type b in chain)
            foreach (var f in b.GetFields(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly).OrderBy(x => x.MetadataToken))
            {
                bool sr = HasAttr(f, "SerializeReference");
                if (f.IsInitOnly || f.IsNotSerialized || !(f.IsPublic || sr || HasAttr(f, "SerializeField"))) continue;
                Type e = Elem(f.FieldType);
                if (sr || Ok(f.FieldType) || (e != null && Elem(e) == null && Ok(e))) l.Add(f);
            }
        layout[t] = l; return l;
    }

    static string Q(string s)
    {
        var b = new StringBuilder("\"");
        foreach (char c in s)
            if (c == '"' || c == '\\') b.Append('\\').Append(c);
            else if (c < 32) b.Append("\\u" + ((int)c).ToString("x4"));
            else b.Append(c);
        return b.Append('"').ToString();
    }

    // Devuelve JSON, o null si es el valor por defecto (se omite).
    string Value(Type t, int depth)
    {
        if (depth > 12) throw new Exception("Profundidad excesiva en " + t);
        if (t.IsEnum)
        {
            NoteEnum(t); return Value(Enum.GetUnderlyingType(t), depth);
        }
        switch (t.FullName)
        {
            case "System.Boolean": { Need(1); int v = D[p++]; if (v > 1) throw new Exception("Booleano invalido"); return v == 1 ? "true" : null; }
            case "System.Byte": { Need(1); int v = D[p++]; return v == 0 ? null : v.ToString(); }
            case "System.SByte": { Need(1); int v = (sbyte)D[p++]; return v == 0 ? null : v.ToString(); }
            case "System.Int16": { Need(2); int v = BitConverter.ToInt16(D, p); p += 2; return v == 0 ? null : v.ToString(); }
            case "System.UInt16":
            case "System.Char": { Need(2); int v = BitConverter.ToUInt16(D, p); p += 2; return v == 0 ? null : v.ToString(); }
            case "System.Int32": { int v = I32(); return v == 0 ? null : v.ToString(); }
            case "System.UInt32": { uint v = (uint)I32(); return v == 0 ? null : v.ToString(); }
            case "System.Int64": { long v = I64(); return v == 0 ? null : v.ToString(); }
            case "System.UInt64": { ulong v = (ulong)I64(); return v == 0 ? null : v.ToString(); }
            case "System.Single": { Need(4); float v = BitConverter.ToSingle(D, p); p += 4; return v == 0 ? null : v.ToString("R", CultureInfo.InvariantCulture); }
            case "System.Double": { Need(8); double v = BitConverter.ToDouble(D, p); p += 8; return v == 0 ? null : v.ToString("R", CultureInfo.InvariantCulture); }
            case "System.String": { string v = Str(); return v == "" ? null : Q(v); }
        }
        if (IsUnityObject(t)) { int f = I32(); long id = I64(); return id == 0 ? null : "{\"file\":" + f + ",\"path\":\"" + id + "\"}"; }
        return Obj(t, depth);
    }

    void NoteEnum(Type t)
    {
        if (Enums.ContainsKey(t.FullName)) return;
        var d = new SortedDictionary<long, string>();
        foreach (var f in t.GetFields(BindingFlags.Static | BindingFlags.Public)) d[Convert.ToInt64(f.GetRawConstantValue())] = f.Name;
        Enums[t.FullName] = d;
    }

    string Obj(Type t, int depth)
    {
        var parts = new List<string>();
        foreach (var f in Fields(t))
        {
            string v; Type e = Elem(f.FieldType);
            try
            {
                if (HasAttr(f, "SerializeReference")) v = e == null ? Rid() : Arr(e, true, depth);
                else v = e == null ? Value(f.FieldType, depth + 1) : Arr(e, false, depth);
            }
            catch (Exception x) { throw new Exception(t.Name + "." + f.Name + " > " + x.Message); }
            Align();
            if (v != null) parts.Add(Q(f.Name) + ":" + v);
        }
        return parts.Count == 0 ? null : "{" + string.Join(",", parts) + "}";
    }
    string Rid() { long r = I64(); return r == -2 ? null : "{\"rid\":\"" + r + "\"}"; }
    string Arr(Type e, bool byRef, int depth)
    {
        int n = I32(); if (n < 0 || n > 200000) throw new Exception("Longitud de lista invalida " + n);
        if (n == 0) return null;
        bool scalar = e.IsPrimitive || e.IsEnum; var l = new List<string>();
        for (int i = 0; i < n; i++)
        {
            string v = byRef ? Rid() : Value(e, depth + 1);
            l.Add(v ?? (byRef ? "null" : e.FullName == "System.Boolean" ? "false" : scalar ? "0" : e.FullName == "System.String" ? "\"\"" : IsUnityObject(e) ? "null" : "{}"));
        }
        Align(); return "[" + string.Join(",", l) + "]";
    }

    string References()
    {
        int ver = I32(); if (ver != 2) throw new Exception("Registro de referencias v" + ver);
        int n = I32(); var l = new List<string>();
        for (int i = 0; i < n; i++)
        {
            long rid = I64(); string c = Str(), ns = Str(), a = Str();
            if (c == "") continue;
            string full = (ns == "" ? "" : ns + ".") + c.Replace('/', '+');
            Type t = Load(a).GetType(full, true); string v = Obj(t, 1); Align();
            l.Add("\"" + rid + "\":{\"type\":" + Q(full) + ",\"data\":" + (v ?? "{}") + "}");
        }
        return l.Count == 0 ? null : "{" + string.Join(",", l) + "}";
    }

    public string Schema(string asm, string full)
    {
        var sb = new StringBuilder(); var seen = new HashSet<Type>(); var q = new Queue<Type>(); q.Enqueue(Load(asm).GetType(full, true));
        while (q.Count > 0)
        {
            Type t = q.Dequeue(); if (!seen.Add(t)) continue;
            sb.AppendLine("## " + t.FullName);
            foreach (var f in Fields(t))
            {
                Type e = Elem(f.FieldType) ?? f.FieldType; sb.AppendLine("  " + f.Name + " : " + f.FieldType.Name + (Elem(f.FieldType) != null ? "<" + e.Name + ">" : "") + (HasAttr(f, "SerializeReference") ? " [ref]" : ""));
                if (e.IsEnum) NoteEnum(e); else if (!e.IsPrimitive && e.FullName != "System.String" && !IsUnityObject(e) && !e.IsInterface) q.Enqueue(e);
            }
        }
        return sb.ToString();
    }

    // Escribe un JSON por linea. Exige consumir exactamente todos los bytes de cada objeto.
    public string Extract(string file, string className, string outPath)
    {
        var f = Open(file); int ok = 0, bad = 0; var errs = new Dictionary<string, int>(); string sample = null;
        using (var w = new StreamWriter(outPath, false, new UTF8Encoding(false)))
            foreach (var o in f.Objs.Where(x => x.ClassId == 114))
            {
                string name; var s = Header(f, o, out name); if (s == null || s[0] != className) continue;
                try
                {
                    Type t = Load(s[2]).GetType((s[1] == "" ? "" : s[1] + ".") + s[0], true);
                    string v = Obj(t, 0); string refs = null;
                    if (p < end) refs = References();
                    if (p != end) throw new Exception("Sobran " + (end - p) + " bytes");
                    w.WriteLine("{\"asset\":" + Q(name) + ",\"data\":" + (v ?? "{}") + (refs == null ? "" : ",\"refs\":" + refs) + "}"); ok++;
                }
                catch (Exception x) { bad++; int c; errs.TryGetValue(x.Message, out c); errs[x.Message] = c + 1; if (sample == null) sample = name; }
            }
        return className + ": " + ok + " ok, " + bad + " con error" + (bad > 0 ? " (ej. " + sample + ")\n" + string.Join("\n", errs.OrderByDescending(x => x.Value).Take(8).Select(x => "  " + x.Value + "x " + x.Key)) : "");
    }

    public void SaveEnums(string path)
    {
        File.WriteAllText(path, "{\n" + string.Join(",\n", Enums.Select(e => "  " + Q(e.Key) + ": {" + string.Join(",", e.Value.Select(v => "\"" + v.Key + "\":" + Q(v.Value))) + "}")) + "\n}\n", new UTF8Encoding(false));
    }
}
