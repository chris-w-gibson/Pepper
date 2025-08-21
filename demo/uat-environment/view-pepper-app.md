# 🌶️ Pepper Dating App - Viewing Instructions

Since we can't install a browser in this environment, here are your options to view the Pepper Dating App:

## Option 1: Copy and Open Locally (Recommended)

1. Copy the file from:
   ```
   /home/chris/Pepper/demo/uat-environment/pepper-web-app.html
   ```

2. Open it in Microsoft Edge or any browser on your local machine

## Option 2: Use WSL Browser Launch

If you're using WSL, you can launch your Windows browser from the Linux terminal:

```bash
# For Microsoft Edge on Windows
explorer.exe "$(wslpath -w /home/chris/Pepper/demo/uat-environment/pepper-web-app.html)"

# Or use the full Windows path
explorer.exe "\\\\wsl$\\Ubuntu\\home\\chris\\Pepper\\demo\\uat-environment\\pepper-web-app.html"
```

## Option 3: Python Web Server

Start a web server and access from your Windows browser:

```bash
cd /home/chris/Pepper/demo/uat-environment
python3 -m http.server 8888
```

Then open in your browser: `http://localhost:8888/pepper-web-app.html`

## What You'll See

The Pepper Dating App is a fully interactive web application featuring:

### Main Navigation
- **Discovery** 🧭 - Browse and match with new people
- **Dates** 💬 - Chat with your matches and maintain streaks
- **Pool** 🏊 - See social posts from people you follow
- **Profile** 👤 - View your badges and persona evolution
- **Store** 🌶️ - Purchase pepper currency

### Key Features
- Mobile-first responsive design
- Working pepper economy (start with 25 peppers)
- Interactive profile cards with personas
- Badge collection system
- Streak tracking
- Social feed functionality
- In-app purchases simulation

The app simulates a real dating experience with gamification elements!