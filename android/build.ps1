<#
Builds publish\WtMfd.apk with the Android SDK's own tools. No Gradle and no downloads.

Needs Android Studio (or a JDK 17+ in JAVA_HOME) and an SDK with a platform and build-tools installed.
The first run creates a signing key in android\signing. Keep that folder: a phone only accepts an
update signed with the same key.
#>
param([string]$VersionName = '1.0', [int]$VersionCode = 1)

$ErrorActionPreference = 'Stop'
$minSdk = 26
$targetSdk = 35

function Invoke-Tool([string]$Exe, [string[]]$Arguments) {
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$(Split-Path $Exe -Leaf) failed with exit code $LASTEXITCODE" }
}

$sdk = @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA\Android\Sdk") |
    Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $sdk) { throw 'Android SDK not found. Set ANDROID_HOME.' }
$jdk = @($env:JAVA_HOME, "$env:ProgramFiles\Android\Android Studio\jbr") |
    Where-Object { $_ -and (Test-Path "$_\bin\javac.exe") } | Select-Object -First 1
if (-not $jdk) { throw 'JDK not found. Install Android Studio or set JAVA_HOME.' }

$tools = (Get-ChildItem "$sdk\build-tools" -Directory | Where-Object Name -match '^\d+(\.\d+)+$' |
    Sort-Object { [version]$_.Name } | Select-Object -Last 1).FullName
$androidJar = "$sdk\platforms\android-$targetSdk\android.jar"
if (-not (Test-Path $androidJar)) { throw "Install the android-$targetSdk platform in the SDK Manager." }

$app = Join-Path $PSScriptRoot 'app'
$publish = Join-Path (Split-Path $PSScriptRoot) 'publish'
$signing = Join-Path $PSScriptRoot 'signing'
# Built on a local disk: some of the SDK tools don't cope with network paths.
$work = Join-Path ([IO.Path]::GetTempPath()) "wtmfd-apk-$PID"
New-Item -ItemType Directory -Force "$work\gen", "$work\classes", "$work\test", "$work\dex", $publish | Out-Null

try {
    $sources = (Get-ChildItem "$app\src" -Recurse -Filter *.java).FullName

    $address = $sources | Where-Object { $_ -like '*ServerAddress.java' }
    Invoke-Tool "$jdk\bin\javac.exe" @('-encoding', 'UTF-8', '-d', "$work\test", $address,
        "$PSScriptRoot\tests\ServerAddressTest.java")
    Invoke-Tool "$jdk\bin\java.exe" @('-cp', "$work\test", 'io.github.wtmfd.ServerAddressTest')

    Invoke-Tool "$tools\aapt2.exe" @('compile', '--dir', "$app\res", '-o', "$work\res.zip")
    Invoke-Tool "$tools\aapt2.exe" @('link', '-o', "$work\app.apk", '-I', $androidJar,
        '--manifest', "$app\AndroidManifest.xml", '--java', "$work\gen",
        '--min-sdk-version', $minSdk, '--target-sdk-version', $targetSdk,
        '--version-name', $VersionName, '--version-code', $VersionCode, "$work\res.zip")

    $generated = (Get-ChildItem "$work\gen" -Recurse -Filter *.java).FullName
    Invoke-Tool "$jdk\bin\javac.exe" (@('-encoding', 'UTF-8', '-source', '8', '-target', '8', '-Xlint:-options',
        '-bootclasspath', "$androidJar;$tools\core-lambda-stubs.jar", '-d', "$work\classes") + $sources + $generated)

    $classes = (Get-ChildItem "$work\classes" -Recurse -Filter *.class).FullName
    Invoke-Tool "$jdk\bin\java.exe" (@('-cp', "$tools\lib\d8.jar", 'com.android.tools.r8.D8', '--release',
        '--min-api', $minSdk, '--lib', $androidJar, '--output', "$work\dex") + $classes)
    Invoke-Tool "$jdk\bin\jar.exe" @('uf', "$work\app.apk", '-C', "$work\dex", 'classes.dex')
    Invoke-Tool "$tools\zipalign.exe" @('-f', '4', "$work\app.apk", "$work\aligned.apk")

    $keystore = Join-Path $signing 'wtmfd.keystore'
    $passwordFile = Join-Path $signing 'password.txt'
    if (-not (Test-Path $keystore)) {
        New-Item -ItemType Directory -Force $signing | Out-Null
        $bytes = [byte[]]::new(24)
        [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
        [IO.File]::WriteAllText($passwordFile, [BitConverter]::ToString($bytes).Replace('-', ''))
        Invoke-Tool "$jdk\bin\keytool.exe" @('-genkeypair', '-keystore', $keystore, '-storetype', 'PKCS12',
            '-storepass:file', $passwordFile, '-alias', 'wtmfd', '-keyalg', 'RSA', '-keysize', '3072',
            '-validity', '10950', '-dname', 'CN=WT MFD')
        Write-Host "Created a signing key in $signing. Keep it private and backed up."
    }
    Invoke-Tool "$jdk\bin\java.exe" @('-jar', "$tools\lib\apksigner.jar", 'sign', '--ks', $keystore,
        '--ks-pass', "file:$passwordFile", '--min-sdk-version', $minSdk, '--v4-signing-enabled', 'false',
        '--out', "$work\WtMfd.apk", "$work\aligned.apk")
    Invoke-Tool "$jdk\bin\java.exe" @('-jar', "$tools\lib\apksigner.jar", 'verify', "$work\WtMfd.apk")

    Copy-Item "$work\WtMfd.apk" $publish -Force
    Write-Host "Built $publish\WtMfd.apk ($([math]::Round((Get-Item "$publish\WtMfd.apk").Length / 1KB)) KB)"
}
finally {
    Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}
