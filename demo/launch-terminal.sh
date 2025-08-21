#!/bin/bash

# Get the absolute path to the HTML file
HTML_FILE="/home/chris/Pepper/demo/web-terminal.html"

# Try to open in various browsers
if command -v xdg-open > /dev/null; then
    echo "Opening Pepper terminal demo in default browser..."
    xdg-open "file://$HTML_FILE"
elif command -v firefox > /dev/null; then
    echo "Opening in Firefox..."
    firefox "file://$HTML_FILE" &
elif command -v chromium > /dev/null; then
    echo "Opening in Chromium..."
    chromium "file://$HTML_FILE" &
elif command -v google-chrome > /dev/null; then
    echo "Opening in Chrome..."
    google-chrome "file://$HTML_FILE" &
else
    echo "No browser found. Please open the following file manually:"
    echo "file://$HTML_FILE"
fi

echo ""
echo "🌶️  Pepper Dating App Terminal Demo"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "The demo is now running in your browser!"
echo ""
echo "Instructions:"
echo "- Type numbers to select menu options"
echo "- Press Enter to submit your choice"
echo "- Follow people to build your dating pool"
echo "- Send spice messages (costs 1 pepper)"
echo "- Check your profile to see badges"
echo ""
echo "Enjoy exploring Pepper! 🌶️"