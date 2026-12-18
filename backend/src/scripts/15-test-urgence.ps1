$base = "http://localhost:5000"

function Appel($m, $u, $b, $t) {
  $h = @{}
  if ($t) { $h["Authorization"] = "Bearer $t" }
  try {
    if ($b) { $r = Invoke-RestMethod -Method $m -Uri "$base$u" -ContentType "application/json" -Body ($b | ConvertTo-Json) -Headers $h }
    else { $r = Invoke-RestMethod -Method $m -Uri "$base$u" -Headers $h }
    return @{ ok = $true; code = 200; data = $r }
  } catch {
    $code = 0
    if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    return @{ ok = $false; code = $code; data = $_.ErrorDetails.Message }
  }
}

$total = 0
$reussis = 0
function Verif($nom, $cond) {
  $script:total++
  if ($cond) { $script:reussis++; Write-Host "[OK]    $nom" -ForegroundColor Green }
  else { Write-Host "[ECHEC] $nom" -ForegroundColor Red }
}

function Login($e) { $r = Appel "Post" "/api/auth/login" @{ email = $e; password = "Test1234" }; return $r.data.token }
$ta = Login "admin@seed.ma"
$tc = Login "citoyen11@seed.ma"
$t1 = Login "citoyen1@seed.ma"
Verif "Connexions administrateur et citoyens" ($ta -and $tc -and $t1)
if (-not ($ta -and $tc -and $t1)) { Write-Host "Connexion impossible : le serveur tourne-t-il ?"; exit }

$r1 = Appel "Post" "/api/complaints" @{ title = "Nid de poule dangereux devant l'ecole"; category = "route"; description = "Les enfants risquent un accident la nuit, c'est urgent" } $tc
$r2 = Appel "Post" "/api/complaints" @{ title = "Banc public un peu abime"; category = "autre"; description = "Un banc du jardin est legerement abime" } $tc
Verif "1. Deux reclamations deposees" ($r1.ok -and $r2.ok)

$u1 = $r1.data.urgency
$u2 = $r2.data.urgency
Verif "2. Reclamation grave : score plafonne a 10, somme superieure a 10" ($u1.score -eq 10 -and $u1.brut -gt 10)
Verif "3. Les raisons citent le lieu sensible et le risque grave" ((@($u1.raisons | Where-Object { $_.type -eq "lieu_sensible" }).Count -ge 1) -and (@($u1.raisons | Where-Object { $_.type -eq "danger_grave" }).Count -ge 1))
Verif "4. Reclamation banale : urgence basse" ($u2.score -le 4 -and $u2.niveau -eq "basse")
Verif "5. La reclamation grave est plus urgente que la banale" ($u1.score -gt $u2.score)

$mauvaises = @($u1.raisons | Where-Object { (-not $_.type) -or (-not $_.libelle) -or ($null -eq $_.points) })
Verif "6. Chaque raison a un type, un libelle et des points" ($mauvaises.Count -eq 0 -and $u1.raisons[0].type -eq "base")

$m = Appel "Get" "/api/complaints/mine?limit=5" $null $tc
$it = $m.data.items | Where-Object { $_.id -eq $r1.data.id }
Verif "7. Les raisons apparaissent dans Mes reclamations" ($m.ok -and (@($it.urgency.raisons).Count -ge 3))

$o = Appel "Get" "/api/complaints/mine?limit=1&page=1500" $null $t1
Verif "8. Les anciennes reclamations (sans raisons) restent lisibles" ($o.ok -and $o.data.items[0].urgency.score -ge 1)

foreach ($id in @($r1.data.id, $r2.data.id)) { if ($id) { $null = Appel "Delete" "/api/complaints/$id" $null $ta } }

Write-Host ""
Write-Host "$reussis / $total tests reussis"