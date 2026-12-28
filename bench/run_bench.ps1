$ErrorActionPreference = 'Stop'
$root = 'd:\Air\bench'
$outDir = Join-Path $root 'out'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$air = 'd:\Air\air.exe'

function Measure-MedianMs {
    param([scriptblock]$Cmd, [int]$Warmup = 1, [int]$Runs = 5)
    for ($i = 0; $i -lt $Warmup; $i++) { $null = & $Cmd }
    $times = @()
    $last = ''
    for ($i = 0; $i -lt $Runs; $i++) {
        $sw = [Diagnostics.Stopwatch]::StartNew()
        $last = (& $Cmd | Out-String).Trim()
        $sw.Stop()
        $times += $sw.Elapsed.TotalMilliseconds
    }
    $sorted = $times | Sort-Object
    $mid = [math]::Floor($sorted.Count / 2)
    [PSCustomObject]@{ MedianMs = $sorted[$mid]; Result = $last }
}

$kernels = @(
    @{ Name='fib'; N='36'; PyRuns=1; Runs=5 },
    @{ Name='sum_mod'; N='50000000'; PyRuns=1; Runs=5 },
    @{ Name='collatz'; N='500000'; PyRuns=1; Runs=5 }
)

$rows = @()

foreach ($k in $kernels) {
    $name = $k.Name
    $n = $k.N
    $airSrc = Join-Path $root "$name.air"
    $cSrc = Join-Path $root "$name.c"
    $rsSrc = Join-Path $root "$name.rs"
    $blSrc = Join-Path $root "blood_bench\$name.blood"
    $jsSrc = Join-Path $root "$name.js"
    $pySrc = Join-Path $root "$name.py"

    $airExe = Join-Path $outDir "${name}_air.exe"
    $cExe = Join-Path $outDir "${name}_c.exe"
    $rsExe = Join-Path $outDir "${name}_rs.exe"
    $blExe = Join-Path $outDir "${name}_bl.exe"

    # Verify .air directly
    $chk = (& $air check $airSrc | Out-String).Trim()
    if ($chk -ne 'OK') { throw "air check failed on $name.air: $chk" }

    # Build native binaries
    $swB = [Diagnostics.Stopwatch]::StartNew()
    & $air build $airSrc -o $airExe | Out-Null
    $swB.Stop(); $airBuildMs = $swB.Elapsed.TotalMilliseconds

    & clang -O3 -march=native $cSrc -o $cExe | Out-Null
    & rustc -O -C target-cpu=native $rsSrc -o $rsExe | Out-Null
    Push-Location (Join-Path $root 'blood_bench')
    & blood build --release "air_bench.$name.main" -o $blExe | Out-Null
    Pop-Location

    $airR = Measure-MedianMs -Runs $k.Runs { & $airExe $n }
    $cR = Measure-MedianMs -Runs $k.Runs { & $cExe $n }
    $rsR = Measure-MedianMs -Runs $k.Runs { & $rsExe $n }
    $blR = Measure-MedianMs -Runs $k.Runs { & $blExe $n }
    $jsR = Measure-MedianMs -Runs $k.Runs { & node $jsSrc $n }
    $pyR = Measure-MedianMs -Warmup 0 -Runs $k.PyRuns { & python $pySrc $n }

    # Verify all outputs match!
    $want = $cR.Result
    foreach ($pair in @(@('Air',$airR.Result), @('Rust',$rsR.Result), @('Blood',$blR.Result), @('Node',$jsR.Result), @('Python',$pyR.Result))) {
        if ($pair[1] -ne $want) {
            throw "MISMATCH on $name($n): C=$want $($pair[0])=$($pair[1])"
        }
    }

    $rows += [PSCustomObject]@{ Kernel=$name; N=$n; Out=$want; Lang='Air (.air)'; SrcB=(Get-Item $airSrc).Length; ExeKB=[math]::Round((Get-Item $airExe).Length/1024,1); Ms=[math]::Round($airR.MedianMs,2); Note="build $([math]::Round($airBuildMs,0))ms" }
    $rows += [PSCustomObject]@{ Kernel=$name; N=$n; Out=$want; Lang='C (Clang -O3)'; SrcB=(Get-Item $cSrc).Length; ExeKB=[math]::Round((Get-Item $cExe).Length/1024,1); Ms=[math]::Round($cR.MedianMs,2); Note='' }
    $rows += [PSCustomObject]@{ Kernel=$name; N=$n; Out=$want; Lang='Rust (-O native)'; SrcB=(Get-Item $rsSrc).Length; ExeKB=[math]::Round((Get-Item $rsExe).Length/1024,1); Ms=[math]::Round($rsR.MedianMs,2); Note='' }
    $rows += [PSCustomObject]@{ Kernel=$name; N=$n; Out=$want; Lang='Blood (--release)'; SrcB=(Get-Item $blSrc).Length; ExeKB=[math]::Round((Get-Item $blExe).Length/1024,1); Ms=[math]::Round($blR.MedianMs,2); Note='' }
    $rows += [PSCustomObject]@{ Kernel=$name; N=$n; Out=$want; Lang='Node.js v26'; SrcB=(Get-Item $jsSrc).Length; ExeKB=0; Ms=[math]::Round($jsR.MedianMs,2); Note='interpreted/JIT' }
    $rows += [PSCustomObject]@{ Kernel=$name; N=$n; Out=$want; Lang='Python 3.12'; SrcB=(Get-Item $pySrc).Length; ExeKB=0; Ms=[math]::Round($pyR.MedianMs,2); Note='interpreted' }
}

$rows | Format-Table -AutoSize
$rows | ConvertTo-Json -Depth 3 | Set-Content (Join-Path $root 'results.json')
