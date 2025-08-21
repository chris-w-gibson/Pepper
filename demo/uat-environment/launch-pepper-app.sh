#!/bin/bash

# Get the absolute path to the HTML file
HTML_FILE="/home/chris/Pepper/demo/uat-environment/pepper-web-app.html"

echo "🌶️  Launching Pepper Dating App..."
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# Try to launch in Edge first, then fall back to other browsers
if command -v microsoft-edge > /dev/null; then
    echo "Opening in Microsoft Edge..."
    microsoft-edge "file://$HTML_FILE" &
elif command -v microsoft-edge-stable > /dev/null; then
    echo "Opening in Microsoft Edge..."
    microsoft-edge-stable "file://$HTML_FILE" &
elif command -v msedge > /dev/null; then
    echo "Opening in Microsoft Edge..."
    msedge "file://$HTML_FILE" &
elif command -v edge > /dev/null; then
    echo "Opening in Microsoft Edge..."
    edge "file://$HTML_FILE" &
elif command -v xdg-open > /dev/null; then
    echo "Opening in default browser..."
    xdg-open "file://$HTML_FILE"
elif command -v google-chrome > /dev/null; then
    echo "Edge not found. Opening in Chrome..."
    google-chrome "file://$HTML_FILE" &
elif command -v firefox > /dev/null; then
    echo "Edge not found. Opening in Firefox..."
    firefox "file://$HTML_FILE" &
else
    echo "No browser found. Please open the following file manually:"
    echo "file://$HTML_FILE"
fi

echo ""
echo "✅ Pepper app is now running in your browser!"
echo ""
echo "🎯 Quick Guide:"
echo "  • Click the navigation tabs at the bottom to explore"
echo "  • In Discovery: Swipe profiles and choose to Enter Pool or Spice Up"
echo "  • In Dates: View your active conversations and streaks"
echo "  • In Pool: See posts from people you follow"
echo "  • In Profile: View your badges and persona evolution"
echo "  • In Store: Purchase more peppers"
echo ""
echo "Enjoy exploring Pepper! 🌶️"