# Lee las copias por carta de cada precon en thetruechase.com -> data/web/precons/STxx.deck
param([int]$From = 1, [int]$To = 38)
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'; $ProgressPreference = 'SilentlyContinue'
$root = Split-Path $PSScriptRoot; $out = "$root\data\web\precons"; New-Item -ItemType Directory -Force $out | Out-Null
$get = { param($u) (Invoke-WebRequest -UseBasicParsing -Uri $u -TimeoutSec 20 -UserAgent 'card-data-client').Content }
$slugs = [regex]::Matches((& $get 'https://thetruechase.com/pages/starter-decks'), '/pages/set/(st(\d\d)-[a-z0-9-]+)') |
    ForEach-Object { [pscustomobject]@{ N = [int]$_.Groups[2].Value; Slug = $_.Groups[1].Value } } | Sort-Object N -Unique
foreach ($s in $slugs | Where-Object { $_.N -ge $From -and $_.N -le $To }) {
    $set = 'ST{0:00}' -f $s.N
    try {
        $t = (& $get "https://thetruechase.com/pages/set/$($s.Slug)") -replace '(?s)<(script|style).*?</\1>', '' -replace '<[^>]+>', ' ' -replace '\s+', ' '
        $rows = @([regex]::Matches($t, '((?:OP|ST|EB|PRB)\d\d-\d{3}|P-\d{3}) Copies in the deck (\d)') | ForEach-Object { "$($_.Groups[2].Value)x$($_.Groups[1].Value)" })
        [IO.File]::WriteAllLines("$out\$set.deck", [string[]]$rows)
        $sum = ($rows | ForEach-Object { [int]"$($_[0])" } | Measure-Object -Sum).Sum
        "$set total=$sum distintas=$($rows.Count)"
    } catch { "$set ERROR $($_.Exception.Message)" }
}
