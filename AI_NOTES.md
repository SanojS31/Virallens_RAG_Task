# AI mistakes caught
- Claude gave a printf command with "!" in double quotes. Git Bash read it as
  history expansion, so .gitignore was not created. Caught from the terminal
  error; fixed with single quotes.