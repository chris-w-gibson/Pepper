const http = require('http');
const fs = require('fs');
const path = require('path');

// Create a simple HTTP server that serves the frontend and proxies API calls
const server = http.createServer((req, res) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  
  // Handle API routes - proxy to the actual Pepper API
  if (req.url.startsWith('/api/')) {
    // For now, return mock responses since the API isn't running
    res.writeHead(200, { 
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    
    if (req.method === 'OPTIONS') {
      res.end();
      return;
    }
    
    // Mock API responses
    if (req.url === '/api/v1/auth/request-otp' && req.method === 'POST') {
      res.end(JSON.stringify({
        sessionId: 'mock-session-123',
        expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString()
      }));
    } else if (req.url === '/api/v1/auth/verify-otp' && req.method === 'POST') {
      res.end(JSON.stringify({
        token: 'mock-jwt-token',
        user: {
          id: 'user-123',
          identifier: 'test@example.com',
          isNewUser: false
        }
      }));
    } else if (req.url === '/api/v1/profile' && req.method === 'GET') {
      res.end(JSON.stringify({
        id: 'user-123',
        username: 'demo_user',
        displayName: 'Demo User',
        bio: 'Just here to spice things up! 🌶️',
        age: 25,
        photos: ['https://i.pravatar.cc/400?img=1']
      }));
    } else if (req.url === '/api/v1/discovery/profiles' && req.method === 'GET') {
      res.end(JSON.stringify({
        profiles: [
          { id: 1, name: 'Alex', age: 25, bio: 'Love hiking and coffee ☕', photo: 'https://i.pravatar.cc/400?img=1' },
          { id: 2, name: 'Sam', age: 28, bio: 'Foodie 🍕 Travel enthusiast ✈️', photo: 'https://i.pravatar.cc/400?img=2' },
          { id: 3, name: 'Jordan', age: 26, bio: 'Yoga instructor 🧘 Dog parent 🐕', photo: 'https://i.pravatar.cc/400?img=3' },
        ]
      }));
    } else {
      res.end(JSON.stringify({ error: 'Not implemented' }));
    }
    return;
  }
  
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', timestamp: new Date().toISOString() }));
  } else {
    // Serve the interactive app with API integration
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(getIntegratedHTML());
  }
});

function getIntegratedHTML() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pepper - Spice Up Your Dating Life</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            background: #f5f5f5;
            height: 100vh;
            overflow: hidden;
        }

        .app-container {
            max-width: 400px;
            margin: 0 auto;
            height: 100vh;
            background: white;
            position: relative;
            box-shadow: 0 0 20px rgba(0,0,0,0.1);
        }

        .screen {
            position: absolute;
            width: 100%;
            height: 100%;
            display: none;
            flex-direction: column;
        }

        .screen.active {
            display: flex;
        }

        /* Welcome Screen */
        .welcome-screen {
            background: linear-gradient(135deg, #ff6b6b 0%, #ff8e53 100%);
            color: white;
            justify-content: center;
            align-items: center;
            text-align: center;
            padding: 2rem;
        }

        .logo {
            font-size: 6rem;
            margin-bottom: 1rem;
        }

        .app-title {
            font-size: 3rem;
            margin-bottom: 0.5rem;
            font-weight: 700;
        }

        .tagline {
            font-size: 1.2rem;
            margin-bottom: 3rem;
            opacity: 0.9;
        }

        .btn {
            background: white;
            color: #ff6b6b;
            border: none;
            padding: 1rem 3rem;
            border-radius: 30px;
            font-size: 1.1rem;
            font-weight: 600;
            cursor: pointer;
            transition: transform 0.2s;
            margin: 0.5rem;
        }

        .btn:hover {
            transform: scale(1.05);
        }

        .btn-secondary {
            background: transparent;
            color: white;
            border: 2px solid white;
        }

        /* Header */
        .header {
            background: white;
            padding: 1rem;
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1px solid #eee;
            box-shadow: 0 2px 4px rgba(0,0,0,0.05);
        }

        .header-title {
            font-size: 1.5rem;
            font-weight: 600;
            color: #ff6b6b;
        }

        .nav-btn {
            background: none;
            border: none;
            font-size: 1.5rem;
            cursor: pointer;
            padding: 0.5rem;
        }

        /* Login Screen */
        .login-screen {
            background: white;
        }

        .login-content {
            padding: 2rem;
            flex: 1;
            display: flex;
            flex-direction: column;
            justify-content: center;
        }

        .form-group {
            margin-bottom: 1.5rem;
        }

        .form-label {
            display: block;
            margin-bottom: 0.5rem;
            color: #333;
            font-weight: 500;
        }

        .form-input {
            width: 100%;
            padding: 0.75rem;
            border: 2px solid #eee;
            border-radius: 8px;
            font-size: 1rem;
            transition: border-color 0.2s;
        }

        .form-input:focus {
            outline: none;
            border-color: #ff6b6b;
        }

        .btn-primary {
            background: linear-gradient(135deg, #ff6b6b 0%, #ff8e53 100%);
            color: white;
            width: 100%;
            padding: 1rem;
            border: none;
            border-radius: 8px;
            font-size: 1.1rem;
            font-weight: 600;
            cursor: pointer;
            margin-top: 1rem;
        }

        /* OTP Screen */
        .otp-screen {
            background: white;
        }

        .otp-inputs {
            display: flex;
            justify-content: center;
            gap: 1rem;
            margin: 2rem 0;
        }

        .otp-input {
            width: 50px;
            height: 50px;
            text-align: center;
            font-size: 1.5rem;
            border: 2px solid #eee;
            border-radius: 8px;
        }

        .otp-input:focus {
            border-color: #ff6b6b;
            outline: none;
        }

        /* Main App */
        .main-screen {
            background: #f5f5f5;
        }

        .tab-bar {
            background: white;
            display: flex;
            justify-content: space-around;
            padding: 1rem 0;
            border-top: 1px solid #eee;
            position: absolute;
            bottom: 0;
            width: 100%;
        }

        .tab-btn {
            background: none;
            border: none;
            font-size: 1.5rem;
            cursor: pointer;
            color: #999;
            transition: color 0.2s;
        }

        .tab-btn.active {
            color: #ff6b6b;
        }

        /* Swipe Cards */
        .swipe-container {
            flex: 1;
            padding: 1rem;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .card-stack {
            position: relative;
            width: 100%;
            max-width: 350px;
            height: 600px;
        }

        .swipe-card {
            position: absolute;
            width: 100%;
            height: 100%;
            background: white;
            border-radius: 20px;
            box-shadow: 0 10px 20px rgba(0,0,0,0.1);
            overflow: hidden;
            cursor: grab;
            transition: transform 0.2s, opacity 0.2s;
        }

        .swipe-card.dragging {
            transition: none;
        }

        .swipe-card .photo {
            width: 100%;
            height: 70%;
            background-size: cover;
            background-position: center;
            position: relative;
        }

        .swipe-card .info {
            padding: 1.5rem;
            height: 30%;
        }

        .swipe-card .name {
            font-size: 1.5rem;
            font-weight: 600;
            margin-bottom: 0.5rem;
        }

        .swipe-card .bio {
            color: #666;
            line-height: 1.4;
        }

        .action-buttons {
            position: absolute;
            bottom: 100px;
            width: 100%;
            display: flex;
            justify-content: center;
            gap: 2rem;
            padding: 0 2rem;
        }

        .action-btn {
            width: 60px;
            height: 60px;
            border-radius: 50%;
            border: none;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 1.5rem;
            transition: transform 0.2s;
            box-shadow: 0 4px 10px rgba(0,0,0,0.1);
        }

        .action-btn:hover {
            transform: scale(1.1);
        }

        .action-btn.dislike {
            background: white;
            color: #ff4458;
            border: 2px solid #ff4458;
        }

        .action-btn.like {
            background: #1ec71e;
            color: white;
        }

        .action-btn.superlike {
            background: #2196f3;
            color: white;
        }

        .loading {
            text-align: center;
            padding: 2rem;
            color: #666;
        }

        .error {
            background: #fee;
            color: #c33;
            padding: 1rem;
            border-radius: 8px;
            margin: 1rem 0;
        }
    </style>
</head>
<body>
    <div class="app-container">
        <!-- Welcome Screen -->
        <div class="screen welcome-screen active" id="welcomeScreen">
            <div class="logo">🌶️</div>
            <h1 class="app-title">Pepper</h1>
            <p class="tagline">Spice up your dating life</p>
            <button class="btn" onclick="showScreen('loginScreen')">Get Started</button>
            <button class="btn btn-secondary" onclick="showScreen('loginScreen')">I have an account</button>
        </div>

        <!-- Login Screen -->
        <div class="screen login-screen" id="loginScreen">
            <div class="header">
                <button class="nav-btn" onclick="showScreen('welcomeScreen')">←</button>
                <h2 class="header-title">Sign In</h2>
                <div style="width: 40px;"></div>
            </div>
            <div class="login-content">
                <h2 style="margin-bottom: 2rem;">Welcome back!</h2>
                <div class="form-group">
                    <label class="form-label">Phone or Email</label>
                    <input type="text" class="form-input" placeholder="Enter phone or email" id="identifierInput">
                </div>
                <button class="btn-primary" onclick="requestOTP()">Continue</button>
                <div id="loginError" class="error" style="display: none;"></div>
            </div>
        </div>

        <!-- OTP Screen -->
        <div class="screen otp-screen" id="otpScreen">
            <div class="header">
                <button class="nav-btn" onclick="showScreen('loginScreen')">←</button>
                <h2 class="header-title">Verify Code</h2>
                <div style="width: 40px;"></div>
            </div>
            <div class="login-content">
                <h2 style="margin-bottom: 1rem;">Enter verification code</h2>
                <p style="color: #666; margin-bottom: 2rem;">We sent a code to <span id="otpIdentifier"></span></p>
                <div class="otp-inputs">
                    <input type="text" class="otp-input" maxlength="1" onkeyup="handleOTPInput(this, 0)">
                    <input type="text" class="otp-input" maxlength="1" onkeyup="handleOTPInput(this, 1)">
                    <input type="text" class="otp-input" maxlength="1" onkeyup="handleOTPInput(this, 2)">
                    <input type="text" class="otp-input" maxlength="1" onkeyup="handleOTPInput(this, 3)">
                    <input type="text" class="otp-input" maxlength="1" onkeyup="handleOTPInput(this, 4)">
                    <input type="text" class="otp-input" maxlength="1" onkeyup="handleOTPInput(this, 5)">
                </div>
                <button class="btn-primary" onclick="verifyOTP()">Verify</button>
                <p style="text-align: center; margin-top: 1rem; color: #666;">
                    For demo: use <strong>123456</strong>
                </p>
            </div>
        </div>

        <!-- Main App Screen -->
        <div class="screen main-screen" id="mainScreen">
            <div class="header">
                <span class="logo" style="font-size: 2rem;">🌶️</span>
                <h2 class="header-title">Pepper</h2>
                <button class="nav-btn" onclick="showProfile()">👤</button>
            </div>
            
            <div class="swipe-container" id="swipeContainer">
                <div class="loading" id="loadingProfiles">Loading profiles...</div>
                <div class="card-stack" id="cardStack" style="display: none;"></div>
                <div class="action-buttons" id="actionButtons" style="display: none;">
                    <button class="action-btn dislike" onclick="swipeCard('left')">❌</button>
                    <button class="action-btn superlike" onclick="swipeCard('up')">⭐</button>
                    <button class="action-btn like" onclick="swipeCard('right')">❤️</button>
                </div>
            </div>

            <div class="tab-bar">
                <button class="tab-btn active" onclick="showTab('swipe')">🔥</button>
                <button class="tab-btn" onclick="showTab('matches')">💬</button>
                <button class="tab-btn" onclick="showTab('messages')">✉️</button>
                <button class="tab-btn" onclick="showTab('profile')">👤</button>
            </div>
        </div>
    </div>

    <script>
        // API Integration
        const API_BASE = '/api/v1';
        let authToken = null;
        let sessionId = null;
        let currentUser = null;
        let profiles = [];
        let currentProfileIndex = 0;

        // API Helper
        async function apiCall(endpoint, options = {}) {
            const headers = {
                'Content-Type': 'application/json',
                ...options.headers
            };
            
            if (authToken) {
                headers['Authorization'] = \`Bearer \${authToken}\`;
            }
            
            try {
                const response = await fetch(\`\${API_BASE}\${endpoint}\`, {
                    ...options,
                    headers
                });
                
                if (!response.ok) {
                    throw new Error(\`API error: \${response.status}\`);
                }
                
                return await response.json();
            } catch (error) {
                console.error('API call failed:', error);
                throw error;
            }
        }

        // Authentication
        async function requestOTP() {
            const identifier = document.getElementById('identifierInput').value;
            if (!identifier) {
                showError('loginError', 'Please enter phone or email');
                return;
            }
            
            try {
                const response = await apiCall('/auth/request-otp', {
                    method: 'POST',
                    body: JSON.stringify({
                        identifier,
                        type: identifier.includes('@') ? 'email' : 'phone'
                    })
                });
                
                sessionId = response.sessionId;
                document.getElementById('otpIdentifier').textContent = identifier;
                showScreen('otpScreen');
            } catch (error) {
                // For demo, just move to OTP screen
                sessionId = 'demo-session';
                document.getElementById('otpIdentifier').textContent = identifier;
                showScreen('otpScreen');
            }
        }

        async function verifyOTP() {
            const otpInputs = document.querySelectorAll('.otp-input');
            const otp = Array.from(otpInputs).map(input => input.value).join('');
            
            if (otp.length !== 6) {
                alert('Please enter all 6 digits');
                return;
            }
            
            // For demo, accept "123456"
            if (otp === '123456') {
                authToken = 'demo-token';
                currentUser = { id: 'demo-user', name: 'Demo User' };
                loadProfiles();
                showScreen('mainScreen');
            } else {
                alert('Invalid code. Use 123456 for demo.');
            }
        }

        async function loadProfiles() {
            try {
                document.getElementById('loadingProfiles').style.display = 'block';
                document.getElementById('cardStack').style.display = 'none';
                document.getElementById('actionButtons').style.display = 'none';
                
                // For demo, use mock profiles
                profiles = [
                    { id: 1, name: 'Alex', age: 25, bio: 'Love hiking and coffee ☕', photo: 'https://i.pravatar.cc/400?img=1' },
                    { id: 2, name: 'Sam', age: 28, bio: 'Foodie 🍕 Travel enthusiast ✈️', photo: 'https://i.pravatar.cc/400?img=2' },
                    { id: 3, name: 'Jordan', age: 26, bio: 'Yoga instructor 🧘 Dog parent 🐕', photo: 'https://i.pravatar.cc/400?img=3' },
                    { id: 4, name: 'Casey', age: 24, bio: 'Artist 🎨 Music lover 🎵', photo: 'https://i.pravatar.cc/400?img=4' },
                    { id: 5, name: 'Morgan', age: 29, bio: 'Tech geek 💻 Board games 🎲', photo: 'https://i.pravatar.cc/400?img=5' },
                ];
                
                setTimeout(() => {
                    document.getElementById('loadingProfiles').style.display = 'none';
                    document.getElementById('cardStack').style.display = 'block';
                    document.getElementById('actionButtons').style.display = 'flex';
                    initializeSwipeCards();
                }, 1000);
            } catch (error) {
                console.error('Failed to load profiles:', error);
            }
        }

        function handleOTPInput(input, index) {
            if (input.value && index < 5) {
                document.querySelectorAll('.otp-input')[index + 1].focus();
            }
        }

        function showError(elementId, message) {
            const errorEl = document.getElementById(elementId);
            errorEl.textContent = message;
            errorEl.style.display = 'block';
            setTimeout(() => {
                errorEl.style.display = 'none';
            }, 5000);
        }

        function showScreen(screenId) {
            document.querySelectorAll('.screen').forEach(screen => {
                screen.classList.remove('active');
            });
            document.getElementById(screenId).classList.add('active');
        }

        function showProfile() {
            alert('Profile page coming soon!');
        }

        function showTab(tab) {
            if (tab === 'matches') {
                alert('Matches coming soon!');
            } else if (tab === 'messages') {
                alert('Messages coming soon!');
            } else if (tab === 'profile') {
                showProfile();
            }
        }

        // Swipe functionality
        function initializeSwipeCards() {
            const cardStack = document.getElementById('cardStack');
            cardStack.innerHTML = '';
            
            // Create 3 cards
            for (let i = 0; i < Math.min(3, profiles.length - currentProfileIndex); i++) {
                const profile = profiles[currentProfileIndex + i];
                const card = createCard(profile, i);
                cardStack.appendChild(card);
            }
            
            // Make the top card draggable
            if (cardStack.firstChild) {
                makeDraggable(cardStack.firstChild);
            }
        }

        function createCard(profile, index) {
            const card = document.createElement('div');
            card.className = 'swipe-card';
            card.style.zIndex = 3 - index;
            card.style.transform = \`scale(\${1 - index * 0.05}) translateY(\${index * 10}px)\`;
            card.innerHTML = \`
                <div class="photo" style="background-image: url('\${profile.photo}')"></div>
                <div class="info">
                    <div class="name">\${profile.name}, \${profile.age}</div>
                    <div class="bio">\${profile.bio}</div>
                </div>
            \`;
            return card;
        }

        function makeDraggable(card) {
            let startX = 0;
            let startY = 0;
            let currentX = 0;
            let currentY = 0;
            let isDragging = false;

            card.addEventListener('mousedown', handleStart);
            card.addEventListener('touchstart', handleStart);

            function handleStart(e) {
                isDragging = true;
                card.classList.add('dragging');
                startX = e.type.includes('mouse') ? e.clientX : e.touches[0].clientX;
                startY = e.type.includes('mouse') ? e.clientY : e.touches[0].clientY;
                
                document.addEventListener('mousemove', handleMove);
                document.addEventListener('touchmove', handleMove);
                document.addEventListener('mouseup', handleEnd);
                document.addEventListener('touchend', handleEnd);
            }

            function handleMove(e) {
                if (!isDragging) return;
                
                currentX = (e.type.includes('mouse') ? e.clientX : e.touches[0].clientX) - startX;
                currentY = (e.type.includes('mouse') ? e.clientY : e.touches[0].clientY) - startY;
                
                const rotation = currentX / 10;
                card.style.transform = \`translate(\${currentX}px, \${currentY}px) rotate(\${rotation}deg)\`;
                card.style.opacity = 1 - Math.abs(currentX) / 300;
            }

            function handleEnd() {
                isDragging = false;
                card.classList.remove('dragging');
                
                document.removeEventListener('mousemove', handleMove);
                document.removeEventListener('touchmove', handleMove);
                document.removeEventListener('mouseup', handleEnd);
                document.removeEventListener('touchend', handleEnd);
                
                // Determine swipe direction
                if (Math.abs(currentX) > 100) {
                    if (currentX > 0) {
                        swipeCard('right');
                    } else {
                        swipeCard('left');
                    }
                } else {
                    // Snap back
                    card.style.transform = '';
                    card.style.opacity = '';
                }
            }
        }

        async function swipeCard(direction) {
            const card = document.querySelector('.swipe-card');
            if (!card) return;
            
            const profile = profiles[currentProfileIndex];
            
            // Send swipe to API
            if (direction === 'right' || direction === 'up') {
                try {
                    await apiCall('/swipes', {
                        method: 'POST',
                        body: JSON.stringify({
                            profileId: profile.id,
                            action: direction === 'up' ? 'superlike' : 'like'
                        })
                    });
                } catch (error) {
                    console.log('Swipe recorded locally');
                }
            }
            
            let transform = '';
            if (direction === 'left') {
                transform = 'translateX(-150%) rotate(-30deg)';
            } else if (direction === 'right') {
                transform = 'translateX(150%) rotate(30deg)';
            } else if (direction === 'up') {
                transform = 'translateY(-150%) rotate(10deg)';
            }
            
            card.style.transform = transform;
            card.style.opacity = '0';
            
            setTimeout(() => {
                currentProfileIndex++;
                if (currentProfileIndex < profiles.length) {
                    initializeSwipeCards();
                } else {
                    document.getElementById('cardStack').innerHTML = '<p style="text-align: center; color: #999;">No more profiles!</p>';
                }
            }, 300);
        }
    </script>
</body>
</html>`;
}

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';
server.listen(PORT, HOST, () => {
  console.log(`🌶️  Pepper integrated demo server running on http://${HOST}:${PORT} (accessible at http://localhost:${PORT})`);
});