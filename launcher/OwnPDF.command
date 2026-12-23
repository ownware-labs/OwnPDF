#!/bin/sh
# Starts OwnPDF on this computer and opens it in your browser. Press Ctrl+C to stop it.
# Usage: sh OwnPDF.command [port]
cd "$(dirname "$0")/app" 2>/dev/null || { echo 'The "app" folder is missing. Extract the whole ZIP file first.'; exit 1; }
port="${1:-5236}"
address="http://localhost:$port/"

open_page() {
  [ -n "$OWNPDF_NO_BROWSER" ] && return
  sleep 1
  if command -v open >/dev/null 2>&1; then open "$address"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$address" >/dev/null 2>&1
  fi
}

echo "OwnPDF runs at $address"
echo "Your files stay on this computer. Press Ctrl+C to stop."
open_page &
# On a Mac without developer tools, "python3" only opens an install window. So Ruby, which is part of macOS, comes first there.
if [ "$(uname)" = Darwin ] && ruby -e 'require "webrick"' 2>/dev/null; then exec ruby -run -e httpd . -p "$port" -b 127.0.0.1
elif command -v python3 >/dev/null 2>&1; then exec python3 -m http.server "$port" --bind 127.0.0.1
elif command -v php >/dev/null 2>&1; then exec php -S "127.0.0.1:$port"
fi
echo 'OwnPDF needs Python 3, Ruby with webrick, or PHP to start. Install one of them and try again.'
exit 1
