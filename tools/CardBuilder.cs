// Une efectos de OPTCGSim + texto oficial en ingles, contrasta ambos y escribe data/cards.json e informes.
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using Dict = System.Collections.Generic.Dictionary<string, object>;

public static class CardBuilder
{
    static readonly JavaScriptSerializer J = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 200 };
    static readonly string[] Types = { "Leader", "Character", "Event", "Stage" }, Colors = { "Red", "Green", "Blue", "Purple", "Black", "Yellow" };
    static object G(object o, string k) { var d = o as Dict; object v; return d != null && d.TryGetValue(k, out v) ? v : null; }
    static int N(object o) { return o == null ? 0 : Convert.ToInt32(o); }
    static IList L(object o) { return o as IList ?? new object[0]; }
    static string S(object o) { return o as string ?? ""; }

    // Quita valores por defecto de los JSON sueltos para igualarlos al volcado compacto.
    static object Compact(object o)
    {
        var d = o as Dict;
        if (d != null)
        {
            if (d.Count == 1 && d.ContainsKey("rid")) return Convert.ToInt64(d["rid"]) < 0 ? null : (object)new Dict { { "rid", d["rid"].ToString() } };
            var r = new Dict(); foreach (var k in d) { var v = Compact(k.Value); if (v != null) r[k.Key] = v; }
            return r.Count == 0 ? null : r;
        }
        var l = o as IList;
        if (l != null) return l.Count == 0 ? null : l.Cast<object>().Select(x => x is IDictionary ? Compact(x) ?? new Dict() : x).ToArray();
        if (o is bool) return (bool)o ? o : null;
        if (o is string) return (string)o == "" ? null : o;
        return o == null || Convert.ToDouble(o) == 0 ? null : o;
    }

    static bool AnyKey(object o, HashSet<string> keys)
    {
        var d = o as Dict;
        if (d != null) return d.Any(k => (keys.Contains(k.Key) && !(k.Value is Dict)) || AnyKey(k.Value, keys));
        var l = o as IList; return l != null && !(o is string) && l.Cast<object>().Any(x => AnyKey(x, keys));
    }
    static bool Has(object fx, params string[] k) { return AnyKey(fx, new HashSet<string>(k)); }

    public static string Run(string root, string simDir, string localDir)
    {
        var sim = new SortedDictionary<string, Dict>(StringComparer.Ordinal); int local = 0;
        foreach (string line in File.ReadLines(root + "/data/raw/cards.jsonl"))
        {
            var o = (Dict)J.DeserializeObject(line); var c = (Dict)G(G(o, "data"), "cardDefinition"); if (c == null) continue;
            string id = S(G(c, "cardID")); if (!Regex.IsMatch(id, @"^((OP|ST|EB|PRB)\d\d-\d{3}|P-\d{3})$")) continue;
            if (G(o, "refs") != null) c["refs"] = G(o, "refs"); sim[id] = c;
        }
        foreach (string f in Directory.GetFiles(localDir + "/Cards", "*.json"))
        {
            var o = (Dict)J.DeserializeObject(File.ReadAllText(f)); var c = (Dict)Compact(G(o, "cardDefinition"));
            var refs = new Dict(); foreach (object r in L(G(G(o, "references"), "RefIds"))) if (Convert.ToInt64(G(r, "rid")) >= 0) refs[G(r, "rid").ToString()] = new Dict { { "type", S(G(G(r, "type"), "class")) }, { "data", Compact(G(r, "data")) ?? new Dict() } };
            if (refs.Count > 0) c["refs"] = refs; sim[S(G(c, "cardID"))] = c; local++;
        }
        var off = new Dictionary<string, Dict>();
        foreach (string f in Directory.GetFiles(root + "/data/web/packs", "*.json"))
            foreach (object o in L(J.DeserializeObject(File.ReadAllText(f))))
            {
                string id = S(G(o, "id")), b = id.Split('_')[0]; if (id == b || !off.ContainsKey(b)) off[b] = (Dict)o;
            }
        var images = new HashSet<string>(new[] { simDir + "/StreamingAssets/Cards", localDir + "/Cards" }.SelectMany(d => Directory.GetFiles(d, "*.*", SearchOption.AllDirectories)).Where(f => f.EndsWith(".png") || f.EndsWith(".jpg")).Select(f => Path.GetFileNameWithoutExtension(f)));

        var outp = new List<Dict>(); var issues = new List<string>(); var st = new SortedDictionary<string, int>(); var kinds = new Dictionary<string, int>(); var noImg = new List<string>();
        var status = new Dictionary<string, string>();
        foreach (string id in sim.Keys.Union(off.Keys).OrderBy(x => x, StringComparer.Ordinal))
        {
            Dict s; sim.TryGetValue(id, out s); Dict o; off.TryGetValue(id, out o); var bad = new List<string>();
            var fx = new Dict(); if (s != null) foreach (string k in new[] { "actionV3s", "cardActions", "refs" }) if (G(s, k) != null) fx[k] = s[k];
            string text = Regex.Replace(S(G(o, "effect")), @"<br\s*/?>", "\n").Trim(), trig = S(G(o, "trigger")).Trim();
            if (text == "-") text = ""; if (trig == "-") trig = "";
            bool hasFx = L(G(fx, "actionV3s")).Count + L(G(fx, "cardActions")).Count > 0;
            if (s != null && o != null)
            {
                string cat = S(G(o, "category")); string scat = Types[N(G(s, "cardType"))];
                if (cat != scat) bad.Add("tipo " + scat + "/" + cat);
                int cost = N(G(o, "cost")), sc = N(G(s, cat == "Leader" ? "cardLife" : "cardCost")); if (cost != sc) bad.Add((cat == "Leader" ? "vida " : "coste ") + sc + "/" + cost);
                if (N(G(o, "power")) != N(G(s, "cardPower"))) bad.Add("poder " + N(G(s, "cardPower")) + "/" + N(G(o, "power")));
                if (N(G(o, "counter")) != N(G(s, "cardCounter"))) bad.Add("counter " + N(G(s, "cardCounter")) + "/" + N(G(o, "counter")));
                string a = string.Join("+", L(G(s, "cardColors")).Cast<object>().Select(x => Colors[N(x)]).OrderBy(x => x)), b = string.Join("+", L(G(o, "colors")).Cast<string>().OrderBy(x => x)); if (a != b) bad.Add("color " + a + "/" + b);
                if (hasFx)
                {
                    // Momento de activacion segun el texto oficial frente al que marca el simulador.
                    var t = new[] { Tuple.Create("[On Play]", new[] { "OnPlay", "OnPlay2" }), Tuple.Create("[When Attacking]", new[] { "OnAttack", "OnAttackLeader" }), Tuple.Create("[On K.O.]", new[] { "OnKO", "OnKOEffectOnly" }), Tuple.Create("[On Block]", new[] { "OnBlock" }), Tuple.Create("[Activate: Main]", new[] { "ActivateMain" }), Tuple.Create("[Counter]", new[] { "Counter" }) };
                    foreach (var x in t) if (Regex.IsMatch(text, @"(^|\n|/|\]\s*)" + Regex.Escape(x.Item1)) && !Has(fx, x.Item2)) bad.Add("falta " + x.Item1);
                    foreach (var x in new[] { Tuple.Create("Blocker", "Blocker"), Tuple.Create("Rush", "Rush"), Tuple.Create("Double Attack", "DoubleAttack"), Tuple.Create("Banish", "Banish") })
                        if (Regex.IsMatch(text, @"(^|\n)\[" + x.Item1 + @"\]\s*(\(|$|\n)") && !Has(fx, x.Item2)) bad.Add("falta [" + x.Item1 + "]");
                    if (trig != "" && !Has(fx, "Trigger")) bad.Add("falta [Trigger]");
                }
            }
            string state = s == null ? "sin_simulador" : hasFx ? (o == null ? "auto_sin_texto_oficial" : bad.Count > 0 ? "revisar" : "auto_sin_verificar") : o == null ? "sin_datos_de_efecto" : (text != "" || trig != "") ? "manual" : bad.Count > 0 ? "revisar" : "sin_efecto";
            status[id] = state; int n; st.TryGetValue(state, out n); st[state] = n + 1;
            foreach (string b in bad) { string k = Regex.Replace(b, @"^(tipo|coste|vida|poder|counter|color) .*", "$1"); kinds.TryGetValue(k, out n); kinds[k] = n + 1; }
            if (bad.Count > 0 || state == "manual") issues.Add(id + "\t" + state + "\t" + string.Join("; ", bad) + "\t" + (text + (trig == "" ? "" : " || " + trig)).Replace("\n", " "));
            bool img = images.Contains(id); if (!img) noImg.Add(id);
            var r = new Dict { { "id", id }, { "name", o != null ? G(o, "name") : G(s, "characterName") }, { "type", o != null ? G(o, "category") : Types[N(G(s, "cardType"))] } };
            r["colors"] = o != null ? G(o, "colors") : L(G(s, "cardColors")).Cast<object>().Select(x => Colors[N(x)]).ToArray();
            bool lead = S(r["type"]) == "Leader"; r[lead ? "life" : "cost"] = o != null ? N(G(o, "cost")) : N(G(s, lead ? "cardLife" : "cardCost"));
            r["power"] = o != null ? N(G(o, "power")) : N(G(s, "cardPower")); r["counter"] = o != null ? N(G(o, "counter")) : N(G(s, "cardCounter"));
            if (o != null) { r["attributes"] = G(o, "attributes"); r["types"] = G(o, "types"); r["rarity"] = G(o, "rarity"); r["text"] = text; r["trigger"] = trig; }
            // Los efectos filtran por estos numeros, no por los tipos oficiales.
            r["simCategories"] = L(G(s, "cardCategories"));
            r["status"] = state; r["image"] = img; if (hasFx) r["effects"] = fx; outp.Add(r);
        }
        File.WriteAllText(root + "/data/cards.json", "[\n" + string.Join(",\n", outp.Select(x => J.Serialize(x))) + "\n]\n", new UTF8Encoding(false));
        File.WriteAllLines(root + "/data/revisar.tsv", new[] { "id\testado\tdiferencia (simulador/oficial)\ttexto oficial" }.Concat(issues), new UTF8Encoding(true));

        var sb = new StringBuilder(); sb.AppendLine("Cartas: " + outp.Count + " (simulador " + sim.Count + ", de ellas " + local + " en JSON suelto; oficiales " + off.Count + ")");
        foreach (var k in st) sb.AppendLine("  " + k.Key + ": " + k.Value);
        sb.AppendLine("Diferencias: " + string.Join(", ", kinds.OrderByDescending(k => k.Value).Select(k => k.Key + "=" + k.Value)));
        sb.AppendLine("Sin imagen: " + noImg.Count + " " + string.Join(",", noImg.Take(40)));

        // Precons: 50 cartas + lider(es), maximo 4 copias, color del lider, cartas existentes.
        var byId = outp.ToDictionary(x => S(x["id"])); int okDecks = 0; var need = new HashSet<string>();
        foreach (string f in Directory.GetFiles(root + "/data/decks", "*.deck", SearchOption.AllDirectories).OrderBy(x => x))
        {
            var e = new List<string>(); var rows = File.ReadAllLines(f).Where(x => x.Trim() != "").Select(x => x.Trim().Split(new[] { 'x' }, 2)).ToList(); int main = 0; var leaders = new List<string>();
            foreach (var x in rows)
            {
                if (!byId.ContainsKey(x[1])) { e.Add("no existe " + x[1]); continue; }
                need.Add(x[1]); if (S(byId[x[1]]["type"]) == "Leader") leaders.Add(x[1]); else { main += int.Parse(x[0]); if (int.Parse(x[0]) > 4) e.Add("mas de 4 " + x[1]); }
            }
            if (main != 50) e.Add("mazo de " + main); if (leaders.Count == 0) e.Add("sin lider");
            foreach (string l in leaders.Take(1)) foreach (var x in rows) if (byId.ContainsKey(x[1]) && S(byId[x[1]]["type"]) != "Leader" && !L(byId[x[1]]["colors"]).Cast<object>().Intersect(L(byId[l]["colors"]).Cast<object>()).Any()) e.Add("color " + x[1]);
            if (e.Count == 0) okDecks++; else sb.AppendLine("  MAZO " + Path.GetFileNameWithoutExtension(f) + " lideres=" + string.Join("/", leaders) + ": " + string.Join(", ", e));
        }
        sb.AppendLine("Mazos validos: " + okDecks + ". Cartas distintas que usan: " + need.Count + " -> " + string.Join(", ", need.GroupBy(x => status[x]).Select(g => g.Key + "=" + g.Count())));
        sb.AppendLine("En mazos, a revisar/manual: " + string.Join(",", need.Where(x => status[x] == "revisar" || status[x] == "manual").OrderBy(x => x)));
        return sb.ToString();
    }
}
