#!/usr/bin/env python3

import os
import sys
import time
import random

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

def clear_screen():
    os.system('clear' if os.name == 'posix' else 'cls')

def pause(seconds=2):
    time.sleep(seconds)

def show_header(pepper_balance=25, streak=7, spark_score=85):
    print(f"{Colors.YELLOW}{Colors.BOLD}")
    print("┌─────────────────────────────────────────────────────────────────┐")
    print("│      🌶️   P E P P E R   D A T I N G   A P P   🌶️              │")
    print("└─────────────────────────────────────────────────────────────────┘")
    print(f"{Colors.END}")
    print(f"{Colors.WHITE}  🌶️  {pepper_balance} peppers  |  🔥 {streak} day streak  |  ✨ Spark Score: {spark_score}{Colors.END}")
    print(f"{Colors.GRAY}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.END}")
    print()

def simulate_typing(text, delay=0.05):
    for char in text:
        print(char, end='', flush=True)
        time.sleep(delay)
    print()

def main():
    # Welcome Screen
    clear_screen()
    print(f"{Colors.GREEN}{Colors.BOLD}🌶️  PEPPER DATING APP - AUTOMATED DEMO 🌶️{Colors.END}")
    print(f"{Colors.GRAY}This demo will automatically walk through the app features{Colors.END}")
    pause(3)
    
    # Coaching Bubble
    clear_screen()
    print(f"{Colors.CYAN}┌─────────────────────────────────────────────────────────────────┐{Colors.END}")
    print(f"{Colors.CYAN}│{Colors.END} {Colors.BOLD}👋 Welcome to Pepper!{Colors.END}")
    print(f"{Colors.CYAN}│{Colors.END}")
    print(f"{Colors.CYAN}│{Colors.END} Your dating journey starts here. Earn peppers,")
    print(f"{Colors.CYAN}│{Colors.END} build streaks, and make meaningful connections!")
    print(f"{Colors.CYAN}└─────────────────────────────────────────────────────────────────┘{Colors.END}")
    pause(3)
    
    # Main Menu
    clear_screen()
    show_header()
    print(f"{Colors.BOLD}Main Menu{Colors.END}")
    print()
    print(f"  {Colors.BLUE}1){Colors.END} 🧭  Discovery Feed {Colors.RED}(3 new){Colors.END}")
    print(f"  {Colors.BLUE}2){Colors.END} 💬  Dates Inbox")
    print(f"  {Colors.BLUE}3){Colors.END} 🏊  Dating Pool")
    print(f"  {Colors.BLUE}4){Colors.END} 👤  My Profile")
    print(f"  {Colors.BLUE}5){Colors.END} 🌶️   Pepper Store")
    print()
    print(f"{Colors.GRAY}> User selects: 1 (Discovery Feed){Colors.END}")
    pause(2)
    
    # Discovery Feed
    clear_screen()
    show_header()
    print(f"{Colors.BLUE}{Colors.BOLD}🧭 DISCOVERY FEED{Colors.END}")
    print()
    print(f"{Colors.WHITE}┌─────────────────────────────────────────────────────────────────┐{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END} {Colors.BOLD}Sam, 28{Colors.END} 🌊 Easy Breezy")
    print(f"{Colors.WHITE}│{Colors.END} {Colors.GRAY}Beach lover, coffee addict{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END} {Colors.YELLOW}🏆 First Date{Colors.END} {Colors.WHITE}⚡ Quick Responder{Colors.END} {Colors.YELLOW}💬 Social Star{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END} [📸 Profile Photo ]")
    print(f"{Colors.WHITE}│{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END}   {Colors.GREEN}[ 💚 Enter Pool ]{Colors.END}    {Colors.YELLOW}[ 🌶️  Spice Up ]{Colors.END}")
    print(f"{Colors.WHITE}└─────────────────────────────────────────────────────────────────┘{Colors.END}")
    print()
    print(f"{Colors.GRAY}> User taps: Enter Pool{Colors.END}")
    pause(2)
    print(f"{Colors.GREEN}✓ Added Sam to your dating pool!{Colors.END}")
    pause(2)
    
    # Dates Inbox
    clear_screen()
    show_header()
    print(f"{Colors.RED}{Colors.BOLD}💬 DATES INBOX{Colors.END}")
    print()
    print(f"{Colors.WHITE}┌─────┬────────────┬────────┬────────────────────────┬────────┐{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END} {Colors.GREEN}●{Colors.END}   │ {Colors.BOLD}Morgan{Colors.END}     │ {Colors.RED}🔥 14{Colors.END}  │ Haha that's hilarious! │ 2m     │")
    print(f"{Colors.WHITE}├─────┼────────────┼────────┼────────────────────────┼────────┤{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END} {Colors.GREEN}●{Colors.END}   │ {Colors.BOLD}Blake{Colors.END}      │ {Colors.RED}🔥 7{Colors.END}   │ Want to grab coffee?   │ 1h     │")
    print(f"{Colors.WHITE}├─────┼────────────┼────────┼────────────────────────┼────────┤{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END}     │ {Colors.GRAY}Avery{Colors.END}      │ {Colors.RED}🔥 3{Colors.END}   │ {Colors.GRAY}You: Sounds good!{Colors.END}     │ {Colors.GRAY}3h{Colors.END}     │")
    print(f"{Colors.WHITE}├─────┼────────────┼────────┼────────────────────────┼────────┤{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END}     │ {Colors.GRAY}Drew{Colors.END}       │ {Colors.GRAY}❄️  21{Colors.END} │ {Colors.GRAY}Nice meeting you!{Colors.END}     │ {Colors.GRAY}2d{Colors.END}     │")
    print(f"{Colors.WHITE}└─────┴────────────┴────────┴────────────────────────┴────────┘{Colors.END}")
    print()
    print(f"{Colors.GRAY}• Active streaks (🔥) show daily engagement")
    print(f"{Colors.GRAY}• Cooled streaks (❄️) show previous streak count{Colors.END}")
    pause(3)
    
    # Dating Pool
    clear_screen()
    show_header()
    print(f"{Colors.GREEN}{Colors.BOLD}🏊 DATING POOL{Colors.END}")
    print()
    print(f"{Colors.WHITE}┌─────────────────────────────────────────────────────────────────┐{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END} {Colors.BOLD}Sam{Colors.END} 🌊 {Colors.CYAN}Easy Breezy{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END} Just discovered this amazing coffee shop! ☕")
    print(f"{Colors.WHITE}│{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END} [📸 Coffee shop photo ]")
    print(f"{Colors.WHITE}│{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END} {Colors.RED}❤️  24{Colors.END}  {Colors.BLUE}💬 7{Colors.END}             {Colors.GRAY}[Double tap to like]{Colors.END}")
    print(f"{Colors.WHITE}└─────────────────────────────────────────────────────────────────┘{Colors.END}")
    print()
    print(f"{Colors.GRAY}> User double-taps photo{Colors.END}")
    pause(1)
    print(f"{Colors.RED}      ❤️{Colors.END}")
    print(f"{Colors.GRAY}    (Heart animation){Colors.END}")
    pause(2)
    
    # Profile with Badge Animation
    clear_screen()
    show_header()
    print(f"{Colors.MAGENTA}{Colors.BOLD}👤 MY PROFILE{Colors.END}")
    print()
    print(f"{Colors.BOLD}✨ Spark Journey{Colors.END}")
    print("┌─────────────────────────────────────────────────────────────────┐")
    print(f"│ Current Persona: 🎢 Thrill Chaser                              │")
    print(f"│ Spark Score: 85/100                                             │")
    print(f"│ Dating Since: 30 days ago                                       │")
    print("└─────────────────────────────────────────────────────────────────┘")
    pause(2)
    
    # Badge Animation
    clear_screen()
    for _ in range(3):
        clear_screen()
        print("\n\n\n\n\n")
        print(f"                    {Colors.YELLOW}⭐{Colors.END}")
        print("\n\n\n\n\n")
        time.sleep(0.2)
        clear_screen()
        print("\n\n\n\n\n")
        print(f"                    {Colors.YELLOW}🌟{Colors.END}")
        print("\n\n\n\n\n")
        time.sleep(0.2)
    
    clear_screen()
    print(f"{Colors.YELLOW}{Colors.BOLD}")
    print("         ✨ NEW BADGE EARNED! ✨")
    print()
    print("        🏆 Conversation Master")
    print("             Gold Tier")
    print(f"{Colors.END}")
    print()
    print(f"{Colors.GRAY}You've started 50 great conversations!{Colors.END}")
    pause(3)
    
    # Spice Message Demo
    clear_screen()
    show_header(pepper_balance=25)
    print(f"{Colors.YELLOW}{Colors.BOLD}🌶️  SPICE MESSAGE DEMO{Colors.END}")
    print()
    print(f"{Colors.WHITE}┌─────────────────────────────────────────────────────────────────┐{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END} Sending a spice message to Jordan...")
    print(f"{Colors.WHITE}│{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END} Message: ", end='')
    simulate_typing("Hey! I saw you're into fitness too. What's your favorite workout?")
    print(f"{Colors.WHITE}│{Colors.END}")
    print(f"{Colors.WHITE}│{Colors.END} Cost: {Colors.YELLOW}🌶️  1 pepper{Colors.END}")
    print(f"{Colors.WHITE}└─────────────────────────────────────────────────────────────────┘{Colors.END}")
    pause(2)
    
    print()
    print(f"{Colors.GREEN}🌶️  Spice message sent!{Colors.END}")
    print(f"{Colors.GRAY}If Jordan doesn't respond in 72 hours, you'll get your pepper back.{Colors.END}")
    pause(1)
    
    # Update header with new balance
    clear_screen()
    show_header(pepper_balance=24)
    
    # Persona Evolution
    print(f"{Colors.MAGENTA}{Colors.BOLD}PERSONA EVOLUTION{Colors.END}")
    print()
    print("Your dating behavior shows you're evolving!")
    print()
    print(f"From: 🎢 Thrill Chaser")
    print(f"  ↓")
    print(f"To:   ✨ Spark Connector")
    print()
    print(f"{Colors.GRAY}You're bringing people together and creating connections!{Colors.END}")
    pause(3)
    
    # Summary
    clear_screen()
    print(f"{Colors.GREEN}{Colors.BOLD}🌶️  PEPPER APP FEATURES DEMONSTRATED 🌶️{Colors.END}")
    print()
    print("✅ Discovery Feed with Enter Pool & Spice Up")
    print("✅ Dates Inbox with Streak Badges")
    print("✅ Dating Pool Social Feed")
    print("✅ Profile with Spark Journey")
    print("✅ Badge Earning Animations")
    print("✅ Spice Message System")
    print("✅ Persona Evolution")
    print("✅ Global Pepper Balance")
    print()
    print(f"{Colors.GRAY}The full app includes:{Colors.END}")
    print("• Story viewer (Instagram-style)")
    print("• Avatar drawer with complete stats")
    print("• First-run coaching bubbles")
    print("• Pepper store for purchases")
    print("• And much more!")
    print()
    print(f"{Colors.YELLOW}Thanks for watching the Pepper demo! 🌶️{Colors.END}")

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        clear_screen()
        print(f"\n{Colors.YELLOW}Demo interrupted. Thanks for watching! 🌶️{Colors.END}\n")
        sys.exit(0)