#!/usr/bin/env python3

import http.server
import socketserver
import os
import webbrowser
import threading
import time

PORT = 8888

class MyHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        super().end_headers()
    
    def do_GET(self):
        if self.path == '/':
            self.path = '/pepper-web-app.html'
        return super().do_GET()

def start_server():
    with socketserver.TCPServer(("", PORT), MyHTTPRequestHandler) as httpd:
        print(f"Server running at http://localhost:{PORT}")
        httpd.serve_forever()

if __name__ == "__main__":
    print("🌶️  Pepper Dating App - Web Server")
    print("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    print("")
    print(f"Starting web server on port {PORT}...")
    
    # Start server in a separate thread
    server_thread = threading.Thread(target=start_server, daemon=True)
    server_thread.start()
    
    # Give server time to start
    time.sleep(1)
    
    print("")
    print("✅ Server is running!")
    print("")
    print("📱 To view the Pepper app, open your browser and go to:")
    print(f"   http://localhost:{PORT}")
    print("")
    print("🎯 Quick Guide:")
    print("  • Click the navigation tabs at the bottom to explore")
    print("  • In Discovery: Swipe profiles and choose to Enter Pool or Spice Up")
    print("  • In Dates: View your active conversations and streaks")
    print("  • In Pool: See posts from people you follow")
    print("  • In Profile: View your badges and persona evolution")
    print("  • In Store: Purchase more peppers")
    print("")
    print("Press Ctrl+C to stop the server")
    print("")
    
    # Try to open browser automatically
    try:
        webbrowser.open(f'http://localhost:{PORT}')
        print("🌐 Attempting to open browser automatically...")
    except:
        print("⚠️  Could not open browser automatically")
        print(f"   Please open http://localhost:{PORT} manually")
    
    # Keep the server running
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\n\n👋 Stopping server... Goodbye!")