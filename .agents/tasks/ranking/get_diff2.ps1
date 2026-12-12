$repo = "c:\Users\Liatris\Documents\SMUnite"
Set-Location $repo

# Try git show with just the hash
$result = git show 5cbd3e4d --name-only
Write-Host $result
