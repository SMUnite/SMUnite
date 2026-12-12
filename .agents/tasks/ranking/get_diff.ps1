$repo = "c:\Users\Liatris\Documents\SMUnite"
$commit = "5cbd3e4d"

# Get list of files changed in this commit
$files = git -C $repo diff-tree --no-commit-id -r --name-only $commit
$files | Out-File -FilePath "$repo\.agents\tasks\ranking\changed_files.txt"

Write-Host "Files changed:"
$files
