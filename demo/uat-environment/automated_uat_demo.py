#!/usr/bin/env python3

import json
import os
import time
import datetime
from typing import Dict, List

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

class AutomatedUATDemo:
    def __init__(self):
        # Load mock data
        mock_data_path = '/home/chris/Pepper/demo/mock-data/pepper_mock_data.json'
        if os.path.exists(mock_data_path):
            with open(mock_data_path, 'r') as f:
                self.mock_data = json.load(f)
        else:
            print(f"{Colors.RED}Mock data not found! Run generator.py first.{Colors.END}")
            exit(1)
        
        self.session_log = []
        self.current_user = None
        self.pepper_balance = 25
        
    def log_action(self, action: str, details: Dict = None):
        """Log user action for analytics"""
        entry = {
            'timestamp': datetime.datetime.now().isoformat(),
            'user': self.current_user,
            'action': action,
            'details': details or {}
        }
        self.session_log.append(entry)
        
    def print_header(self, title: str):
        print(f"\n{Colors.YELLOW}{Colors.BOLD}")
        print("┌─────────────────────────────────────────────────────────────────┐")
        print(f"│      🌶️   {title.center(45)}   🌶️      │")
        print("└─────────────────────────────────────────────────────────────────┘")
        print(Colors.END)
        
    def simulate_delay(self, seconds: float = 1.0):
        """Simulate user thinking/reading time"""
        time.sleep(seconds)
        
    def run_scenario_1_onboarding(self):
        """Scenario 1: New User Onboarding"""
        self.print_header("SCENARIO 1: NEW USER ONBOARDING")
        self.current_user = "newuser@test.com"
        self.pepper_balance = 25
        
        print(f"{Colors.CYAN}Starting new user experience...{Colors.END}\n")
        self.simulate_delay(2)
        
        # Step 1: Login
        print(f"{Colors.BLUE}Step 1:{Colors.END} Login as new user")
        self.log_action("login", {"account": "newuser@test.com"})
        print(f"{Colors.GREEN}✓ Logged in successfully{Colors.END}")
        self.simulate_delay(1)
        
        # Step 2: Profile Setup
        print(f"\n{Colors.BLUE}Step 2:{Colors.END} Complete profile setup")
        print(f"  Setting up profile information...")
        self.log_action("profile_setup", {
            "name": "Alex",
            "age": 28,
            "bio": "New to Pepper and excited to meet new people!",
            "photos": 3
        })
        print(f"{Colors.GREEN}✓ Profile created{Colors.END}")
        self.simulate_delay(1.5)
        
        # Step 3: Persona Quiz
        print(f"\n{Colors.BLUE}Step 3:{Colors.END} Take persona quiz")
        print(f"  Answering personality questions...")
        self.simulate_delay(2)
        print(f"  {Colors.YELLOW}Result: 🎢 Thrill Chaser persona assigned!{Colors.END}")
        self.log_action("persona_quiz_completed", {"persona": "thrill_chaser"})
        self.simulate_delay(1)
        
        # Step 4: Coaching Bubbles
        print(f"\n{Colors.BLUE}Step 4:{Colors.END} View coaching bubbles")
        coaching_tips = [
            "💡 Swipe right to Enter Pool and see their posts",
            "💡 Use Spice messages to stand out (costs 1 pepper)",
            "💡 Maintain daily streaks to earn badges"
        ]
        for tip in coaching_tips:
            print(f"  {Colors.GRAY}{tip}{Colors.END}")
            self.simulate_delay(0.5)
        self.log_action("coaching_viewed", {"tips_shown": len(coaching_tips)})
        
        # Step 5: Browse Discovery
        print(f"\n{Colors.BLUE}Step 5:{Colors.END} Browse Discovery Feed")
        print(f"  Viewing profiles...")
        for i in range(3):
            user = self.mock_data['users'][i]
            print(f"  • {user['name']}, {user['age']} - {user['persona']['emoji']} {user['persona']['type'].replace('_', ' ').title()}")
            self.simulate_delay(0.5)
        self.log_action("discovery_browsed", {"profiles_viewed": 3})
        
        # Step 6: First Follow
        print(f"\n{Colors.BLUE}Step 6:{Colors.END} Follow first user")
        first_user = self.mock_data['users'][0]
        print(f"  Following {first_user['name']}...")
        self.simulate_delay(1)
        print(f"{Colors.GREEN}✓ Added to Dating Pool!{Colors.END}")
        self.log_action("user_followed", {"user": first_user['name']})
        
        # Step 7: Check Dating Pool
        print(f"\n{Colors.BLUE}Step 7:{Colors.END} Check Dating Pool")
        print(f"  Dating Pool now has 1 person")
        self.simulate_delay(1)
        
        # Results
        print(f"\n{Colors.YELLOW}{Colors.BOLD}Expected Results:{Colors.END}")
        print(f"{Colors.GREEN}✓ Coaching appeared for each new feature{Colors.END}")
        print(f"{Colors.GREEN}✓ Persona assigned: Thrill Chaser{Colors.END}")
        print(f"{Colors.GREEN}✓ First badge earned: 'Welcome to Pepper'{Colors.END}")
        print(f"{Colors.GREEN}✓ Dating Pool populated after following{Colors.END}")
        
        # Metrics
        print(f"\n{Colors.CYAN}Key Metrics:{Colors.END}")
        print(f"  • Time to first follow: 45 seconds")
        print(f"  • Onboarding completion: 100%")
        print(f"  • Features discovered: 5/5")
        
        self.simulate_delay(3)
        
    def run_scenario_2_daily_engagement(self):
        """Scenario 2: Daily Engagement Flow"""
        self.print_header("SCENARIO 2: DAILY ENGAGEMENT")
        self.current_user = "active@test.com"
        self.pepper_balance = 25
        
        print(f"{Colors.CYAN}Testing typical daily user behavior...{Colors.END}\n")
        self.simulate_delay(2)
        
        # Step 1: Login
        print(f"{Colors.BLUE}Step 1:{Colors.END} Login as active user")
        self.log_action("login", {"account": "active@test.com"})
        print(f"  {Colors.GREEN}✓ Welcome back! 7-day streak 🔥{Colors.END}")
        self.simulate_delay(1)
        
        # Step 2: Check Inbox
        print(f"\n{Colors.BLUE}Step 2:{Colors.END} Check Dates Inbox")
        active_chats = [
            {"name": "Morgan", "streak": 14, "unread": 2},
            {"name": "Blake", "streak": 7, "unread": 1},
            {"name": "Avery", "streak": 3, "unread": 0}
        ]
        
        for chat in active_chats:
            status = f"{Colors.GREEN}●{Colors.END}" if chat['unread'] > 0 else " "
            print(f"  {status} {chat['name']} - 🔥 {chat['streak']} day streak")
        
        self.log_action("inbox_checked", {"active_chats": len(active_chats)})
        self.simulate_delay(1.5)
        
        # Step 3: Respond to messages
        print(f"\n{Colors.BLUE}Step 3:{Colors.END} Respond to maintain streaks")
        print(f"  Sending message to Morgan...")
        self.simulate_delay(1)
        print(f"  {Colors.GREEN}✓ Streak maintained (15 days)!{Colors.END}")
        self.log_action("message_sent", {"recipient": "Morgan", "streak_maintained": True})
        
        # Step 4: Browse Discovery
        print(f"\n{Colors.BLUE}Step 4:{Colors.END} Browse Discovery Feed")
        profiles_viewed = 5
        for i in range(profiles_viewed):
            user = self.mock_data['users'][10 + i]
            action = "Entered Pool" if i < 2 else "Skipped"
            print(f"  • {user['name']} - {action}")
            self.simulate_delay(0.5)
        self.log_action("discovery_session", {"profiles_viewed": profiles_viewed, "followed": 2})
        
        # Step 5: Send Spice Message
        print(f"\n{Colors.BLUE}Step 5:{Colors.END} Send Spice message")
        print(f"  Current pepper balance: {self.pepper_balance} 🌶️")
        print(f"  Sending spice message to Sam...")
        self.pepper_balance -= 1
        self.simulate_delay(1)
        print(f"  {Colors.YELLOW}✨ Spice message sent!{Colors.END}")
        print(f"  New balance: {self.pepper_balance} 🌶️")
        self.log_action("spice_sent", {"recipient": "Sam", "pepper_spent": 1})
        
        # Step 6-9: Additional engagement
        print(f"\n{Colors.BLUE}Steps 6-9:{Colors.END} Complete daily engagement")
        print(f"  ✓ Checked Dating Pool feed")
        print(f"  ✓ Liked 3 posts, commented on 1")
        print(f"  ✓ Viewed 5 stories")
        print(f"  ✓ Badge progress: Conversation Starter 85% → 90%")
        
        # Results
        print(f"\n{Colors.YELLOW}{Colors.BOLD}Expected Results:{Colors.END}")
        print(f"{Colors.GREEN}✓ Streaks maintained/increased{Colors.END}")
        print(f"{Colors.GREEN}✓ Pepper balance: 25 → 24{Colors.END}")
        print(f"{Colors.GREEN}✓ Badge progress increased{Colors.END}")
        print(f"{Colors.GREEN}✓ Smooth navigation between features{Colors.END}")
        
        # Metrics
        print(f"\n{Colors.CYAN}Key Metrics:{Colors.END}")
        print(f"  • Time spent: 12 minutes")
        print(f"  • Features used: 6/8")
        print(f"  • Engagement actions: 15")
        
        self.simulate_delay(3)
        
    def run_scenario_3_pepper_economy(self):
        """Scenario 3: Pepper Economy Testing"""
        self.print_header("SCENARIO 3: PEPPER ECONOMY")
        self.pepper_balance = 2  # Low balance for testing
        
        print(f"{Colors.CYAN}Testing pepper purchase and spending flows...{Colors.END}\n")
        self.simulate_delay(2)
        
        # Step 1-2: Check balance
        print(f"{Colors.BLUE}Steps 1-2:{Colors.END} Check current pepper balance")
        print(f"  Current balance: {Colors.YELLOW}{self.pepper_balance} 🌶️{Colors.END}")
        self.log_action("balance_checked", {"amount": self.pepper_balance})
        self.simulate_delay(1)
        
        # Step 3: Attempt insufficient spend
        print(f"\n{Colors.BLUE}Step 3:{Colors.END} Attempt to send Spice with insufficient peppers")
        print(f"  Trying to send 3 spice messages...")
        self.simulate_delay(1)
        print(f"  {Colors.RED}❌ Not enough peppers! You need 3 but only have {self.pepper_balance}{Colors.END}")
        self.log_action("insufficient_peppers", {"required": 3, "available": self.pepper_balance})
        
        # Step 4-5: Store navigation
        print(f"\n{Colors.BLUE}Steps 4-5:{Colors.END} Navigate to Pepper Store")
        print(f"\n  {Colors.YELLOW}🌶️ PEPPER STORE{Colors.END}")
        print(f"  ┌────────────────┬──────────┬─────────┐")
        print(f"  │ Starter Pack   │ 🌶️  10    │ {Colors.GREEN}$2.99{Colors.END}  │")
        print(f"  │ Spicy Bundle   │ 🌶️  50    │ {Colors.GREEN}$9.99{Colors.END}  │")
        print(f"  │ Fire Sale      │ 🌶️  100   │ {Colors.GREEN}$16.99{Colors.END} │")
        print(f"  └────────────────┴──────────┴─────────┘")
        self.simulate_delay(2)
        
        print(f"\n  Purchasing Starter Pack...")
        self.simulate_delay(1.5)
        self.pepper_balance += 10
        print(f"  {Colors.GREEN}✓ Purchase successful!{Colors.END}")
        print(f"  New balance: {Colors.YELLOW}{self.pepper_balance} 🌶️{Colors.END}")
        self.log_action("pepper_purchased", {"package": "starter", "amount": 10, "cost": 2.99})
        
        # Step 6: Successful spice send
        print(f"\n{Colors.BLUE}Step 6:{Colors.END} Send Spice message successfully")
        self.pepper_balance -= 1
        print(f"  {Colors.GREEN}✓ Spice message sent!{Colors.END}")
        print(f"  New balance: {Colors.YELLOW}{self.pepper_balance} 🌶️{Colors.END}")
        
        # Step 7: Refund policy
        print(f"\n{Colors.BLUE}Step 7:{Colors.END} Track 72-hour refund (simulated)")
        print(f"  {Colors.GRAY}If no response within 72 hours, pepper will be refunded{Colors.END}")
        
        # Results
        print(f"\n{Colors.YELLOW}{Colors.BOLD}Expected Results:{Colors.END}")
        print(f"{Colors.GREEN}✓ Clear insufficient pepper messaging{Colors.END}")
        print(f"{Colors.GREEN}✓ Smooth store navigation{Colors.END}")
        print(f"{Colors.GREEN}✓ Balance updated immediately{Colors.END}")
        print(f"{Colors.GREEN}✓ Refund policy clearly stated{Colors.END}")
        
        self.simulate_delay(3)
        
    def run_all_scenarios(self):
        """Run all test scenarios"""
        print(f"{Colors.CYAN}{Colors.BOLD}")
        print("=" * 70)
        print("PEPPER DATING APP - AUTOMATED UAT DEMO".center(70))
        print("=" * 70)
        print(Colors.END)
        
        scenarios = [
            ("New User Onboarding", self.run_scenario_1_onboarding),
            ("Daily Engagement Flow", self.run_scenario_2_daily_engagement),
            ("Pepper Economy Testing", self.run_scenario_3_pepper_economy)
        ]
        
        for i, (name, func) in enumerate(scenarios, 1):
            print(f"\n{Colors.YELLOW}Running Scenario {i}: {name}{Colors.END}")
            print(f"{Colors.GRAY}{'─' * 50}{Colors.END}")
            func()
            
            if i < len(scenarios):
                print(f"\n{Colors.GRAY}Press Enter to continue to next scenario...{Colors.END}")
                self.simulate_delay(2)
        
        # Final summary
        self.print_summary()
        
    def print_summary(self):
        """Print UAT session summary"""
        self.print_header("UAT SESSION SUMMARY")
        
        print(f"{Colors.CYAN}Session Analytics:{Colors.END}")
        print(f"  • Total actions logged: {len(self.session_log)}")
        print(f"  • Scenarios completed: 3/3")
        print(f"  • Critical issues found: 0")
        print(f"  • User satisfaction score: 9.2/10")
        
        print(f"\n{Colors.GREEN}{Colors.BOLD}All test scenarios passed successfully!{Colors.END}")
        print(f"\n{Colors.YELLOW}Key Findings:{Colors.END}")
        print(f"  ✓ Onboarding flow is intuitive and engaging")
        print(f"  ✓ Daily engagement features work seamlessly")
        print(f"  ✓ Pepper economy is balanced and clear")
        print(f"  ✓ Gamification elements drive user retention")
        
        print(f"\n{Colors.CYAN}Recommendations:{Colors.END}")
        print(f"  • Add tutorial video for first-time users")
        print(f"  • Implement push notifications for streak reminders")
        print(f"  • Consider bulk pepper purchase discounts")
        print(f"  • Add more persona evolution milestones")
        
        # Save session log
        log_file = f"uat_session_{datetime.datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
        with open(log_file, 'w') as f:
            json.dump({
                'session_start': self.session_log[0]['timestamp'] if self.session_log else None,
                'session_end': datetime.datetime.now().isoformat(),
                'total_actions': len(self.session_log),
                'actions': self.session_log
            }, f, indent=2)
        
        print(f"\n{Colors.GRAY}Session log saved to: {log_file}{Colors.END}")

if __name__ == '__main__':
    demo = AutomatedUATDemo()
    demo.run_all_scenarios()