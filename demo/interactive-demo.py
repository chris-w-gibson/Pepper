#!/usr/bin/env python3

import os
import sys
import time
import random
from datetime import datetime

# ANSI color codes
class Colors:
    RED = '\033[91m'
    GREEN = '\033[92m'
    YELLOW = '\033[93m'
    BLUE = '\033[94m'
    MAGENTA = '\033[95m'
    CYAN = '\033[96m'
    WHITE = '\033[97m'
    GRAY = '\033[90m'
    BOLD = '\033[1m'
    END = '\033[0m'

# User state
class UserState:
    def __init__(self):
        self.name = "Alex"
        self.pepper_balance = 25
        self.current_streak = 7
        self.persona = "thrill_chaser"
        self.spark_score = 85
        self.following = []
        self.unread_messages = 3
        self.badges = [
            {"name": "First Date", "tier": "bronze", "emoji": "💘"},
            {"name": "Quick Responder", "tier": "silver", "emoji": "⚡"},
            {"name": "Conversation Starter", "tier": "gold", "emoji": "💬"}
        ]

user = UserState()

# Discovery profiles
discovery_profiles = [
    {"name": "Sam", "age": 28, "persona": "easy_breezy", "bio": "Beach lover, coffee addict", "badges": 3},
    {"name": "Jordan", "age": 25, "persona": "focus_flame", "bio": "Entrepreneur, fitness enthusiast", "badges": 5},
    {"name": "Riley", "age": 30, "persona": "spark_connector", "bio": "Social butterfly, foodie", "badges": 4},
    {"name": "Casey", "age": 27, "persona": "steady_anchor", "bio": "Nature photographer, hiker", "badges": 6}
]

personas = {
    "thrill_chaser": {"emoji": "🎢", "name": "Thrill Chaser"},
    "focus_flame": {"emoji": "🔥", "name": "Focus Flame"},
    "spark_connector": {"emoji": "✨", "name": "Spark Connector"},
    "easy_breezy": {"emoji": "🌊", "name": "Easy Breezy"},
    "steady_anchor": {"emoji": "⚓", "name": "Steady Anchor"},
    "plan_flare": {"emoji": "📅", "name": "Plan Flare"}
}

def clear_screen():
    os.system('clear' if os.name == 'posix' else 'cls')

def show_header():
    clear_screen()
    print(f"{Colors.YELLOW}{Colors.BOLD}")
    print("┌─────────────────────────────────────────────────────────────────┐")
    print("│      🌶️   P E P P E R   D A T I N G   A P P   🌶️              │")
    print("└─────────────────────────────────────────────────────────────────┘")
    print(f"{Colors.END}")
    print(f"{Colors.WHITE}  🌶️  {user.pepper_balance} peppers  |  🔥 {user.current_streak} day streak  |  ✨ Spark Score: {user.spark_score}{Colors.END}")
    print(f"{Colors.GRAY}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.END}")
    print()

def show_coaching(title, message):
    print(f"{Colors.CYAN}┌─────────────────────────────────────────────────────────────────┐{Colors.END}")
    print(f"{Colors.CYAN}│{Colors.END} {Colors.BOLD}{title}{Colors.END}")
    print(f"{Colors.CYAN}│{Colors.END}")
    print(f"{Colors.CYAN}│{Colors.END} {message}")
    print(f"{Colors.CYAN}└─────────────────────────────────────────────────────────────────┘{Colors.END}")
    print()
    input("Press Enter to continue...")

def main_menu():
    show_header()
    print(f"{Colors.BOLD}Main Menu{Colors.END}")
    print()
    print(f"  {Colors.BLUE}1){Colors.END} 🧭  Discovery Feed {Colors.RED}(3 new){Colors.END}" if user.unread_messages > 0 else f"  {Colors.BLUE}1){Colors.END} 🧭  Discovery Feed")
    print(f"  {Colors.BLUE}2){Colors.END} 💬  Dates Inbox")
    print(f"  {Colors.BLUE}3){Colors.END} 🏊  Dating Pool")
    print(f"  {Colors.BLUE}4){Colors.END} 👤  My Profile")
    print(f"  {Colors.BLUE}5){Colors.END} 🌶️   Pepper Store")
    print(f"  {Colors.GRAY}6){Colors.END} Exit")
    print()
    
    choice = input("Choose option (1-6): ")
    return choice

def discovery_feed():
    show_header()
    print(f"{Colors.BLUE}{Colors.BOLD}🧭 DISCOVERY FEED{Colors.END}")
    print()
    
    for i, profile in enumerate(discovery_profiles):
        print(f"{Colors.WHITE}┌─────────────────────────────────────────────────────────────────┐{Colors.END}")
        print(f"{Colors.WHITE}│{Colors.END} {Colors.BOLD}{profile['name']}, {profile['age']}{Colors.END} {personas[profile['persona']]['emoji']} {personas[profile['persona']]['name']}")
        print(f"{Colors.WHITE}│{Colors.END} {Colors.GRAY}{profile['bio']}{Colors.END}")
        print(f"{Colors.WHITE}│{Colors.END} {Colors.YELLOW}🏆 {profile['badges']} badges{Colors.END}")
        print(f"{Colors.WHITE}└─────────────────────────────────────────────────────────────────┘{Colors.END}")
        print()
        print(f"  {Colors.GREEN}1) 💚 Enter Pool (Follow){Colors.END}")
        print(f"  {Colors.YELLOW}2) 🌶️  Spice Up (1 pepper){Colors.END}")
        print(f"  {Colors.GRAY}3) Skip →{Colors.END}")
        print()
        
        action = input("Choose action (1-3): ")
        
        if action == "1":
            print(f"{Colors.GREEN}✓ Added {profile['name']} to your dating pool!{Colors.END}")
            user.following.append(profile['name'])
            time.sleep(2)
        elif action == "2":
            if user.pepper_balance > 0:
                message = input("Write a spicy message (max 140 chars): ")
                if len(message) <= 140:
                    user.pepper_balance -= 1
                    print(f"{Colors.GREEN}🌶️  Spice message sent!{Colors.END}")
                    print(f"{Colors.GRAY}If they don't respond in 72 hours, you'll get your pepper back.{Colors.END}")
                else:
                    print(f"{Colors.RED}Message too long!{Colors.END}")
            else:
                print(f"{Colors.RED}❌ Not enough peppers!{Colors.END}")
            time.sleep(2)
        
        if i < len(discovery_profiles) - 1:
            show_header()
            print(f"{Colors.BLUE}{Colors.BOLD}🧭 DISCOVERY FEED{Colors.END}")
            print()
    
    print(f"{Colors.GRAY}No more profiles to show right now!{Colors.END}")
    input("\nPress Enter to continue...")

def dates_inbox():
    show_header()
    print(f"{Colors.RED}{Colors.BOLD}💬 DATES INBOX{Colors.END}")
    print()
    
    chats = [
        {"name": "Morgan", "streak": 14, "last_msg": "Haha that's hilarious!", "unread": True, "time": "2m"},
        {"name": "Blake", "streak": 7, "last_msg": "Want to grab coffee?", "unread": True, "time": "1h"},
        {"name": "Avery", "streak": 3, "last_msg": "You: Sounds good!", "unread": False, "time": "3h"},
        {"name": "Drew", "streak": 0, "last_msg": "Nice meeting you!", "unread": False, "time": "2d", "cooled": 21}
    ]
    
    print(f"{Colors.WHITE}┌─────┬────────────┬────────┬────────────────────────┬────────┐{Colors.END}")
    print(f"{Colors.WHITE}│     │ Name       │ Streak │ Last Message           │ Time   │{Colors.END}")
    print(f"{Colors.WHITE}├─────┼────────────┼────────┼────────────────────────┼────────┤{Colors.END}")
    
    for chat in chats:
        indicator = f"{Colors.GREEN}●{Colors.END}" if chat["unread"] else " "
        name = f"{Colors.BOLD}{chat['name']}{Colors.END}" if chat["unread"] else f"{Colors.GRAY}{chat['name']}{Colors.END}"
        
        if chat["streak"] > 0:
            streak = f"{Colors.RED}🔥 {chat['streak']}{Colors.END}"
        else:
            streak = f"{Colors.GRAY}❄️  {chat.get('cooled', 0)}{Colors.END}"
        
        msg = chat["last_msg"] if chat["unread"] else f"{Colors.GRAY}{chat['last_msg']}{Colors.END}"
        time_str = chat["time"] if chat["unread"] else f"{Colors.GRAY}{chat['time']}{Colors.END}"
        
        print(f"{Colors.WHITE}│{Colors.END} {indicator}   │ {name:<10} │ {streak:<6} │ {msg:<22} │ {time_str:<6} {Colors.WHITE}│{Colors.END}")
    
    print(f"{Colors.WHITE}└─────┴────────────┴────────┴────────────────────────┴────────┘{Colors.END}")
    print()
    print(f"{Colors.GRAY}Tip: Swipe left to archive chats{Colors.END}")
    print()
    input("Press Enter to continue...")

def dating_pool():
    show_header()
    print(f"{Colors.GREEN}{Colors.BOLD}🏊 DATING POOL{Colors.END}")
    print()
    
    if len(user.following) == 0:
        print(f"{Colors.GRAY}Your dating pool is empty!{Colors.END}")
        print(f"{Colors.GRAY}Follow people in Discovery to see their posts here.{Colors.END}")
    else:
        posts = [
            {"user": user.following[0] if user.following else "Someone", "content": "Just tried the new coffee place downtown ☕", "likes": 12, "comments": 3},
            {"user": user.following[0] if user.following else "Someone", "content": "Perfect weather for a hike today! 🏔️", "likes": 24, "comments": 7}
        ]
        
        for post in posts:
            print(f"{Colors.WHITE}┌─────────────────────────────────────────────────────────────────┐{Colors.END}")
            print(f"{Colors.WHITE}│{Colors.END} {Colors.BOLD}{post['user']}{Colors.END}")
            print(f"{Colors.WHITE}│{Colors.END} {post['content']}")
            print(f"{Colors.WHITE}│{Colors.END}")
            print(f"{Colors.WHITE}│{Colors.END} {Colors.GRAY}❤️  {post['likes']} likes  💬 {post['comments']} comments{Colors.END}")
            print(f"{Colors.WHITE}└─────────────────────────────────────────────────────────────────┘{Colors.END}")
            print()
            
            action = input("Press Enter to continue or type 'like' to like: ")
            if action.lower() == 'like':
                print(f"{Colors.RED}❤️  Liked!{Colors.END}")
                time.sleep(1)
            print()
    
    input("Press Enter to continue...")

def profile():
    show_header()
    print(f"{Colors.MAGENTA}{Colors.BOLD}👤 MY PROFILE{Colors.END}")
    print()
    
    print(f"{Colors.BOLD}✨ Spark Journey{Colors.END}")
    print("┌─────────────────────────────────────────────────────────────────┐")
    print(f"│ Current Persona: {personas[user.persona]['emoji']} {personas[user.persona]['name']:<30} │")
    print(f"│ Spark Score: {user.spark_score}/100                                       │")
    print(f"│ Dating Since: 30 days ago                                       │")
    print("└─────────────────────────────────────────────────────────────────┘")
    print()
    
    print(f"{Colors.BOLD}🏆 My Badges{Colors.END}")
    for badge in user.badges:
        tier_color = Colors.YELLOW if badge["tier"] == "gold" else Colors.WHITE if badge["tier"] == "silver" else Colors.GRAY
        print(f"  {badge['emoji']} {tier_color}{badge['name']}{Colors.END} - {badge['tier'].capitalize()}")
    print()
    
    print(f"{Colors.BOLD}📊 Stats{Colors.END}")
    print(f"  Total Matches: 47")
    print(f"  Total Dates: 12")
    print(f"  Response Time: 2.5h avg")
    print(f"  Current Streak: {user.current_streak} days")
    print()
    
    # Random badge earn
    if random.random() > 0.7:
        print()
        print(f"{Colors.YELLOW}{Colors.BOLD}✨ NEW BADGE EARNED! ✨{Colors.END}")
        print(f"{Colors.YELLOW}🏆 Profile Pro - Gold Tier{Colors.END}")
        print(f"{Colors.GRAY}You've completed your profile 100%!{Colors.END}")
        user.badges.append({"name": "Profile Pro", "tier": "gold", "emoji": "🏆"})
        print()
    
    input("Press Enter to continue...")

def pepper_store():
    show_header()
    print(f"{Colors.YELLOW}{Colors.BOLD}🌶️  PEPPER STORE{Colors.END}")
    print()
    print(f"Current Balance: {Colors.YELLOW}{user.pepper_balance} peppers{Colors.END}")
    print()
    
    packages = [
        {"name": "Starter Pack", "peppers": 10, "price": "$2.99"},
        {"name": "Spicy Bundle", "peppers": 50, "price": "$9.99"},
        {"name": "Fire Sale", "peppers": 100, "price": "$16.99"},
        {"name": "Inferno Pack", "peppers": 500, "price": "$69.99"}
    ]
    
    print(f"{Colors.WHITE}┌────────────────┬──────────┬─────────┐{Colors.END}")
    print(f"{Colors.WHITE}│ Package        │ Peppers  │ Price   │{Colors.END}")
    print(f"{Colors.WHITE}├────────────────┼──────────┼─────────┤{Colors.END}")
    
    for pkg in packages:
        print(f"{Colors.WHITE}│ {pkg['name']:<14} │ 🌶️  {pkg['peppers']:<5} │ {Colors.GREEN}{pkg['price']:<7}{Colors.END} {Colors.WHITE}│{Colors.END}")
    
    print(f"{Colors.WHITE}└────────────────┴──────────┴─────────┘{Colors.END}")
    print()
    print(f"{Colors.GRAY}💡 Tip: Complete daily tasks to earn free peppers!{Colors.END}")
    print()
    input("Press Enter to continue...")

def main():
    # Welcome
    clear_screen()
    print(f"{Colors.GREEN}{Colors.BOLD}🌶️  Welcome to Pepper Dating App Demo!{Colors.END}")
    time.sleep(2)
    
    show_coaching("👋 Welcome to Pepper!", "Your dating journey starts here. Earn peppers, build streaks, and make meaningful connections!")
    
    # Main loop
    while True:
        choice = main_menu()
        
        if choice == "1":
            discovery_feed()
        elif choice == "2":
            dates_inbox()
        elif choice == "3":
            dating_pool()
        elif choice == "4":
            profile()
        elif choice == "5":
            pepper_store()
        elif choice == "6":
            clear_screen()
            print(f"{Colors.YELLOW}{Colors.BOLD}Thanks for using Pepper! 🌶️{Colors.END}")
            print()
            sys.exit(0)
        else:
            print(f"{Colors.RED}Invalid option. Please try again.{Colors.END}")
            time.sleep(1)

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        clear_screen()
        print(f"\n{Colors.YELLOW}Thanks for using Pepper! 🌶️{Colors.END}\n")
        sys.exit(0)