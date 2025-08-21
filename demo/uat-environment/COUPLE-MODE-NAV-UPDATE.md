# Couple Mode Navigation Update

## 🎯 Overview

The navigation has been updated to be **context-aware** based on relationship mode:

### **Single Mode Navigation:**
1. 🧭 **Discover** - Swipe through profiles
2. 💬 **Matches** - View and chat with matches
3. 🌶️ **Pepper** - Check balance and earn more
4. 👤 **Profile** - Settings and preferences

### **Couple Mode Navigation:**
1. 💑 **Dashboard** - Couple stats and quick actions
2. 📍 **Dates** - Curated date ideas in your area
3. 🗺️ **Quests** - Active and available relationship quests
4. 👤 **Profile** - Settings and mode switching

## 🔄 What Changes When You Switch Modes

### **Single → Couple:**
- "Discover" becomes "Dashboard" (💑)
- "Matches" becomes "Dates" (📍)
- "Pepper" becomes "Quests" (🗺️)
- Profile stays the same but shows couple status

### **Key Benefits:**
- **No confusion** - Navigation reflects your current needs
- **Relevant content** - Couples see date ideas, not matches
- **Clear purpose** - Each screen has a specific couple-focused goal

## 📱 New Screens Added

### **Dates Screen (📍)**
Shows location-based date ideas organized by:
- **Tonight** - Immediate date options
- **This Weekend** - Plan ahead options
- Each date shows: distance, price, ratings, availability

### **Quests Screen (🗺️)**
Manages your couple challenges:
- **Active Quests** - Track progress on current challenges
- **Available Quests** - Browse new quests to start
- Shows XP rewards, difficulty levels, time limits

## 🎨 Design Consistency

Both new screens follow the same design pattern:
- Clean card-based layouts
- "See all" progressive disclosure
- Clear icons and descriptions
- Consistent with the simplified UI approach

## 💡 Usage Flow

**For Singles:**
```
Discovery → Like/Pass → Match → Chat → Date → Activate Couple Mode
```

**For Couples:**
```
Dashboard → Check Stats → Browse Dates → Start Quest → Earn XP → Level Up
```

## 🚀 Implementation Details

- Navigation dynamically updates when mode changes
- Screen routing is mode-aware
- Pepper balance remains visible in header for both modes
- Quick actions on dashboard link to the new screens

This update makes the app feel like **two cohesive experiences in one** - a dating app for singles and a relationship enhancement app for couples, with smooth transitions between them.