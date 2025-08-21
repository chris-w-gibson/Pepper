#!/usr/bin/env python3

import json
import os
import sys
import time
import random
from datetime import datetime, timedelta
from typing import Dict, List, Optional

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

class PepperUATApp:
    def __init__(self, mock_data_path: str = None):
        # Load mock data
        if mock_data_path and os.path.exists(mock_data_path):
            with open(mock_data_path, 'r') as f:
                self.mock_data = json.load(f)
        else:
            # Use minimal mock data if file not found
            self.mock_data = self._generate_minimal_mock_data()
        
        # Current user state
        self.current_user = None
        self.pepper_balance = 25
        self.following = []
        self.current_screen = 'login'
        self.session_actions = []  # Track all user actions for UAT
        self.session_start = datetime.now()
        
        # Discovery queue
        self.discovery_queue = list(self.mock_data['users'][:20])
        random.shuffle(self.discovery_queue)
        
    def _generate_minimal_mock_data(self) -> Dict:
        """Generate minimal mock data if file not available"""
        personas = ['thrill_chaser', 'focus_flame', 'spark_connector', 'easy_breezy', 'steady_anchor', 'plan_flare']
        
        users = []
        for i in range(20):
            users.append({
                'id': f'user_{i}',
                'name': f'User{i}',
                'age': 25 + (i % 10),
                'bio': f'Bio for user {i}',
                'city': 'New York',
                'persona': {
                    'type': random.choice(personas),
                    'emoji': '🎯'
                },
                'photos': [f'photo_{i}.jpg'],
                'badges': [
                    {'name': 'First Date', 'emoji': '💘', 'tier': 'bronze'}
                ],
                'stats': {
                    'spark_score': 75,
                    'current_streak': 5
                }
            })
        
        chats = []
        for i in range(10):
            chats.append({
                'id': f'chat_{i}',
                'participants': ['current_user', f'user_{i}'],
                'last_message': {
                    'text': 'Hey, how are you?',
                    'timestamp': datetime.now().isoformat()
                },
                'streak': {
                    'count': random.randint(0, 14),
                    'is_active': random.choice([True, False])
                },
                'unread_count': random.randint(0, 3)
            })
        
        posts = []
        for i in range(15):
            posts.append({
                'id': f'post_{i}',
                'user': {
                    'name': f'User{i % 10}',
                    'persona': random.choice(personas)
                },
                'content': f'Post content {i}',
                'engagement': {
                    'likes': random.randint(5, 50),
                    'comments': random.randint(0, 10)
                }
            })
        
        return {
            'users': users,
            'chats': chats,
            'posts': posts,
            'stories': [],
            'test_accounts': [
                {
                    'email': 'test@pepper.com',
                    'password': 'test123',
                    'scenario': 'active_user'
                }
            ]
        }
    
    def clear_screen(self):
        os.system('clear' if os.name == 'posix' else 'cls')
    
    def log_action(self, action: str, details: Dict = None):
        """Log user action for UAT analysis"""
        self.session_actions.append({
            'timestamp': datetime.now().isoformat(),
            'action': action,
            'screen': self.current_screen,
            'details': details or {}
        })
    
    def show_header(self):
        self.clear_screen()
        print(f"{Colors.YELLOW}{Colors.BOLD}")
        print("┌─────────────────────────────────────────────────────────────────┐")
        print("│      🌶️   P E P P E R   D A T I N G   A P P   (UAT)   🌶️      │")
        print("└─────────────────────────────────────────────────────────────────┘")
        print(f"{Colors.END}")
        
        if self.current_user:
            streak = self.current_user.get('stats', {}).get('current_streak', 7)
            spark = self.current_user.get('stats', {}).get('spark_score', 85)
            print(f"{Colors.WHITE}  🌶️  {self.pepper_balance} peppers  |  🔥 {streak} day streak  |  ✨ Spark Score: {spark}{Colors.END}")
        
        print(f"{Colors.GRAY}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.END}")
        print()
    
    def login_screen(self):
        self.show_header()
        print(f"{Colors.CYAN}{Colors.BOLD}Welcome to Pepper UAT Environment{Colors.END}")
        print()
        print("Test Accounts Available:")
        print()
        
        for i, account in enumerate(self.mock_data.get('test_accounts', [])):
            print(f"{Colors.BLUE}{i+1}){Colors.END} {account['email']}")
            print(f"   {Colors.GRAY}{account['description']}{Colors.END}")
            print()
        
        print(f"{Colors.BLUE}0){Colors.END} Use mock user profile")
        print()
        
        choice = input("Select account (number): ")
        
        try:
            choice = int(choice)
            if choice == 0:
                # Use first mock user
                self.current_user = self.mock_data['users'][0]
                self.log_action('login', {'type': 'mock_user', 'user_id': self.current_user['id']})
            elif 1 <= choice <= len(self.mock_data.get('test_accounts', [])):
                # Use test account
                account = self.mock_data['test_accounts'][choice-1]
                self.current_user = self._get_user_for_scenario(account['scenario'])
                self.log_action('login', {'type': 'test_account', 'scenario': account['scenario']})
            else:
                print(f"{Colors.RED}Invalid choice{Colors.END}")
                time.sleep(1)
                return
                
            self.current_screen = 'main_menu'
            print(f"{Colors.GREEN}✓ Logged in successfully!{Colors.END}")
            time.sleep(1)
            
        except ValueError:
            print(f"{Colors.RED}Please enter a number{Colors.END}")
            time.sleep(1)
    
    def _get_user_for_scenario(self, scenario: str) -> Dict:
        """Get appropriate user profile for test scenario"""
        if scenario == 'new_user':
            return {
                'id': 'new_user_1',
                'name': 'NewUser',
                'age': 25,
                'persona': {'type': 'undeclared', 'emoji': '❓'},
                'badges': [],
                'stats': {'spark_score': 50, 'current_streak': 0},
                'photos': ['default.jpg']
            }
        elif scenario == 'premium_user':
            self.pepper_balance = 500
            user = self.mock_data['users'][0].copy()
            user['premium'] = True
            return user
        elif scenario == 'inactive_user':
            user = self.mock_data['users'][1].copy()
            user['stats']['current_streak'] = 0
            user['stats']['last_active'] = (datetime.now() - timedelta(days=30)).isoformat()
            return user
        else:
            # Active user - default
            return self.mock_data['users'][0]
    
    def main_menu(self):
        self.show_header()
        print(f"{Colors.BOLD}Main Menu{Colors.END}")
        print()
        
        # Show notification badges
        unread_count = sum(1 for chat in self.mock_data['chats'][:5] if chat.get('unread_count', 0) > 0)
        
        print(f"  {Colors.BLUE}1){Colors.END} 🧭  Discovery Feed {Colors.RED}({len(self.discovery_queue)} new){Colors.END}")
        print(f"  {Colors.BLUE}2){Colors.END} 💬  Dates Inbox {Colors.RED}({unread_count} unread){Colors.END}" if unread_count > 0 else f"  {Colors.BLUE}2){Colors.END} 💬  Dates Inbox")
        print(f"  {Colors.BLUE}3){Colors.END} 🏊  Dating Pool")
        print(f"  {Colors.BLUE}4){Colors.END} 📸  Stories")
        print(f"  {Colors.BLUE}5){Colors.END} 👤  My Profile")
        print(f"  {Colors.BLUE}6){Colors.END} 🌶️   Pepper Store")
        print(f"  {Colors.BLUE}7){Colors.END} ⚙️   Settings")
        print(f"  {Colors.GRAY}8){Colors.END} 📊  View Session Report")
        print(f"  {Colors.GRAY}9){Colors.END} Exit")
        print()
        
        choice = input("Choose option (1-9): ")
        self.log_action('menu_selection', {'choice': choice})
        
        if choice == '1':
            self.current_screen = 'discovery'
            self.discovery_feed()
        elif choice == '2':
            self.current_screen = 'dates'
            self.dates_inbox()
        elif choice == '3':
            self.current_screen = 'pool'
            self.dating_pool()
        elif choice == '4':
            self.current_screen = 'stories'
            self.stories_viewer()
        elif choice == '5':
            self.current_screen = 'profile'
            self.profile_view()
        elif choice == '6':
            self.current_screen = 'store'
            self.pepper_store()
        elif choice == '7':
            self.current_screen = 'settings'
            self.settings()
        elif choice == '8':
            self.show_session_report()
        elif choice == '9':
            self.exit_app()
        else:
            print(f"{Colors.RED}Invalid option{Colors.END}")
            time.sleep(1)
    
    def discovery_feed(self):
        if not self.discovery_queue:
            self.show_header()
            print(f"{Colors.GRAY}No more profiles to show right now!{Colors.END}")
            print(f"{Colors.GRAY}Check back later for more matches.{Colors.END}")
            input("\nPress Enter to continue...")
            return
        
        profile = self.discovery_queue[0]
        
        self.show_header()
        print(f"{Colors.BLUE}{Colors.BOLD}🧭 DISCOVERY FEED{Colors.END}")
        print()
        
        # Profile card
        print(f"{Colors.WHITE}┌─────────────────────────────────────────────────────────────────┐{Colors.END}")
        print(f"{Colors.WHITE}│{Colors.END} {Colors.BOLD}{profile['name']}, {profile['age']}{Colors.END} {profile['persona']['emoji']} {profile['persona']['type'].replace('_', ' ').title()}")
        print(f"{Colors.WHITE}│{Colors.END} 📍 {profile.get('city', 'New York')}")
        print(f"{Colors.WHITE}│{Colors.END}")
        print(f"{Colors.WHITE}│{Colors.END} {Colors.GRAY}{profile.get('bio', 'No bio yet')[:60]}...{Colors.END}")
        print(f"{Colors.WHITE}│{Colors.END}")
        
        # Show badges
        if profile.get('badges'):
            badges_str = ' '.join([f"{b['emoji']}" for b in profile['badges'][:3]])
            print(f"{Colors.WHITE}│{Colors.END} {badges_str}")
            print(f"{Colors.WHITE}│{Colors.END}")
        
        print(f"{Colors.WHITE}│{Colors.END} [📸 {len(profile.get('photos', []))} photos]")
        print(f"{Colors.WHITE}└─────────────────────────────────────────────────────────────────┘{Colors.END}")
        print()
        
        # Stats
        stats = profile.get('stats', {})
        print(f"  ✨ Spark Score: {stats.get('spark_score', 75)}")
        print(f"  🏆 {len(profile.get('badges', []))} badges earned")
        print()
        
        # Actions
        print(f"  {Colors.GREEN}1) 💚 Enter Pool (Follow){Colors.END}")
        print(f"  {Colors.YELLOW}2) 🌶️  Spice Up (1 pepper){Colors.END}")
        print(f"  {Colors.BLUE}3) 👀 View Full Profile{Colors.END}")
        print(f"  {Colors.GRAY}4) Skip →{Colors.END}")
        print(f"  {Colors.GRAY}5) Back to menu{Colors.END}")
        print()
        
        action = input("Choose action (1-5): ")
        self.log_action('discovery_action', {'profile_id': profile['id'], 'action': action})
        
        if action == '1':
            self.following.append(profile['id'])
            print(f"{Colors.GREEN}✓ Added {profile['name']} to your dating pool!{Colors.END}")
            self.discovery_queue.pop(0)
            time.sleep(2)
            if self.discovery_queue:
                self.discovery_feed()
        elif action == '2':
            self.send_spice_message(profile)
        elif action == '3':
            self.view_full_profile(profile)
        elif action == '4':
            self.discovery_queue.pop(0)
            if self.discovery_queue:
                self.discovery_feed()
        elif action == '5':
            return
    
    def send_spice_message(self, profile: Dict):
        self.show_header()
        print(f"{Colors.YELLOW}{Colors.BOLD}🌶️  SPICE MESSAGE{Colors.END}")
        print()
        
        if self.pepper_balance < 1:
            print(f"{Colors.RED}❌ Not enough peppers! You need at least 1 pepper.{Colors.END}")
            print()
            print("Options:")
            print("1) Go to Pepper Store")
            print("2) Back")
            
            choice = input("Choice: ")
            if choice == '1':
                self.current_screen = 'store'
                self.pepper_store()
            return
        
        print(f"Sending a spice message to {Colors.BOLD}{profile['name']}{Colors.END}")
        print(f"Current balance: {Colors.YELLOW}{self.pepper_balance} peppers{Colors.END}")
        print()
        print("Write your message (max 140 chars):")
        message = input("> ")
        
        if len(message) > 140:
            print(f"{Colors.RED}Message too long! Please keep it under 140 characters.{Colors.END}")
            time.sleep(2)
            return
        
        if message.strip():
            self.pepper_balance -= 1
            self.log_action('spice_message_sent', {
                'recipient': profile['id'],
                'message_length': len(message),
                'pepper_spent': 1
            })
            
            print()
            print(f"{Colors.GREEN}🌶️  Spice message sent!{Colors.END}")
            print(f"{Colors.GRAY}If {profile['name']} doesn't respond in 72 hours, you'll get your pepper back.{Colors.END}")
            self.discovery_queue.pop(0)
            time.sleep(3)
    
    def dates_inbox(self):
        self.show_header()
        print(f"{Colors.RED}{Colors.BOLD}💬 DATES INBOX{Colors.END}")
        print()
        
        # Get relevant chats
        chats = self.mock_data['chats'][:10]
        
        if not chats:
            print(f"{Colors.GRAY}No conversations yet!{Colors.END}")
            print(f"{Colors.GRAY}Start following people in Discovery to match and chat.{Colors.END}")
            input("\nPress Enter to continue...")
            return
        
        print("Your conversations:")
        print()
        print(f"{Colors.WHITE}┌───┬──────────────┬────────┬─────────────────────────┬────────┐{Colors.END}")
        print(f"{Colors.WHITE}│ # │ Name         │ Streak │ Last Message           │ Time   │{Colors.END}")
        print(f"{Colors.WHITE}├───┼──────────────┼────────┼─────────────────────────┼────────┤{Colors.END}")
        
        for i, chat in enumerate(chats):
            # Get other user
            other_user_id = [p for p in chat['participants'] if p != 'current_user'][0]
            other_user = next((u for u in self.mock_data['users'] if u['id'] == other_user_id), None)
            
            if not other_user:
                other_user = {'name': 'User', 'id': other_user_id}
            
            streak = chat['streak']['count'] if chat['streak']['is_active'] else 0
            streak_display = f"{Colors.RED}🔥{streak}{Colors.END}" if streak > 0 else f"{Colors.GRAY}❄️ {Colors.END}"
            
            unread = "●" if chat.get('unread_count', 0) > 0 else " "
            name_display = f"{Colors.BOLD}{other_user['name']}{Colors.END}" if chat.get('unread_count', 0) > 0 else other_user['name']
            
            last_msg = chat.get('last_message', {}).get('text', 'No messages')[:20] + "..."
            
            print(f"{Colors.WHITE}│{Colors.END} {i+1} │ {name_display:<12} │ {streak_display:<6} │ {last_msg:<23} │ 2m ago │")
        
        print(f"{Colors.WHITE}└───┴──────────────┴────────┴─────────────────────────┴────────┘{Colors.END}")
        print()
        print("Select conversation (1-10) or 0 to go back: ", end='')
        
        choice = input()
        if choice == '0':
            return
        
        try:
            idx = int(choice) - 1
            if 0 <= idx < len(chats):
                self.view_conversation(chats[idx])
        except:
            print(f"{Colors.RED}Invalid selection{Colors.END}")
            time.sleep(1)
    
    def view_conversation(self, chat: Dict):
        self.show_header()
        
        # Get other user info
        other_user_id = [p for p in chat['participants'] if p != 'current_user'][0]
        other_user = next((u for u in self.mock_data['users'] if u['id'] == other_user_id), None)
        
        if not other_user:
            other_user = {'name': 'User', 'id': other_user_id}
        
        print(f"{Colors.BOLD}💬 Chat with {other_user['name']}{Colors.END}")
        print(f"Streak: {Colors.RED}🔥 {chat['streak']['count']}{Colors.END}" if chat['streak']['is_active'] else f"{Colors.GRAY}Streak cooled{Colors.END}")
        print(f"{Colors.GRAY}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.END}")
        print()
        
        # Show recent messages
        messages = chat.get('messages', [])
        if messages:
            for msg in messages[-5:]:  # Show last 5 messages
                sender = "You" if msg['sender_id'] == 'current_user' else other_user['name']
                print(f"{Colors.CYAN}{sender}:{Colors.END} {msg['text']}")
                print()
        else:
            print(f"{Colors.GRAY}No messages yet. Start the conversation!{Colors.END}")
        
        print()
        print("Actions:")
        print("1) Send message")
        print("2) View profile")
        print("3) Back to inbox")
        
        action = input("Choice: ")
        
        if action == '1':
            message = input("Your message: ")
            if message.strip():
                print(f"{Colors.GREEN}✓ Message sent!{Colors.END}")
                self.log_action('message_sent', {'chat_id': chat['id'], 'recipient': other_user_id})
                time.sleep(1)
        elif action == '2':
            self.view_full_profile(other_user)
    
    def dating_pool(self):
        self.show_header()
        print(f"{Colors.GREEN}{Colors.BOLD}🏊 DATING POOL{Colors.END}")
        print()
        
        # Filter posts from followed users
        followed_posts = [p for p in self.mock_data['posts'] if any(f in str(p.get('user_id', '')) for f in self.following)]
        
        if not followed_posts:
            posts = self.mock_data['posts'][:5]  # Show some posts anyway for demo
        else:
            posts = followed_posts[:10]
        
        if not posts:
            print(f"{Colors.GRAY}Your dating pool is empty!{Colors.END}")
            print(f"{Colors.GRAY}Follow people in Discovery to see their posts here.{Colors.END}")
            input("\nPress Enter to continue...")
            return
        
        for i, post in enumerate(posts[:3]):  # Show 3 posts
            user = post.get('user', {})
            print(f"{Colors.WHITE}┌─────────────────────────────────────────────────────────────────┐{Colors.END}")
            print(f"{Colors.WHITE}│{Colors.END} {Colors.BOLD}{user.get('name', 'User')}{Colors.END} {user.get('persona', '🎯')}")
            print(f"{Colors.WHITE}│{Colors.END}")
            print(f"{Colors.WHITE}│{Colors.END} {post['content']}")
            print(f"{Colors.WHITE}│{Colors.END}")
            print(f"{Colors.WHITE}│{Colors.END} {Colors.RED}❤️  {post['engagement']['likes']}{Colors.END}  {Colors.BLUE}💬 {post['engagement']['comments']}{Colors.END}")
            print(f"{Colors.WHITE}└─────────────────────────────────────────────────────────────────┘{Colors.END}")
            print()
        
        print("Actions:")
        print("1) Like a post")
        print("2) Comment on a post")
        print("3) Create your own post")
        print("4) Back to menu")
        
        action = input("Choice: ")
        
        if action == '1':
            post_num = input("Which post number? ")
            print(f"{Colors.RED}❤️  Liked!{Colors.END}")
            self.log_action('post_liked', {'post_index': post_num})
            time.sleep(1)
        elif action == '2':
            post_num = input("Which post number? ")
            comment = input("Your comment: ")
            if comment.strip():
                print(f"{Colors.GREEN}✓ Comment posted!{Colors.END}")
                self.log_action('comment_posted', {'post_index': post_num})
                time.sleep(1)
        elif action == '3':
            self.create_post()
    
    def create_post(self):
        self.show_header()
        print(f"{Colors.GREEN}{Colors.BOLD}📝 CREATE POST{Colors.END}")
        print()
        
        print("What's on your mind?")
        content = input("> ")
        
        if content.strip():
            print()
            print("Post type:")
            print("1) Text only")
            print("2) With photo")
            
            post_type = input("Choice: ")
            
            print(f"{Colors.GREEN}✓ Post created!{Colors.END}")
            self.log_action('post_created', {'type': post_type, 'length': len(content)})
            time.sleep(2)
    
    def stories_viewer(self):
        self.show_header()
        print(f"{Colors.MAGENTA}{Colors.BOLD}📸 STORIES{Colors.END}")
        print()
        
        stories = self.mock_data.get('stories', [])[:5]
        
        if not stories:
            print(f"{Colors.GRAY}No stories available right now{Colors.END}")
            input("\nPress Enter to continue...")
            return
        
        print("Available stories:")
        print()
        
        for i, story in enumerate(stories):
            user = story.get('user', {})
            viewed = "○" if not story.get('is_seen') else "●"
            print(f"{i+1}. {viewed} {user.get('name', 'User')} - {len(story.get('items', []))} items")
        
        print()
        print("Select story to view (1-5) or 0 to go back: ", end='')
        
        choice = input()
        if choice != '0':
            try:
                idx = int(choice) - 1
                if 0 <= idx < len(stories):
                    self.view_story(stories[idx])
            except:
                pass
    
    def view_story(self, story: Dict):
        self.show_header()
        user = story.get('user', {})
        items = story.get('items', [])
        
        print(f"{Colors.MAGENTA}{Colors.BOLD}📸 {user.get('name', 'User')}'s Story{Colors.END}")
        print()
        
        for i, item in enumerate(items):
            print(f"[{i+1}/{len(items)}] {item.get('type', 'photo').upper()}")
            if item.get('caption'):
                print(f"{Colors.GRAY}{item['caption']}{Colors.END}")
            print()
            print(f"{Colors.GRAY}Press Enter for next, or type 'skip' to exit{Colors.END}")
            
            response = input()
            if response.lower() == 'skip':
                break
        
        self.log_action('story_viewed', {'story_id': story['id'], 'items_viewed': i+1})
        print(f"{Colors.GREEN}✓ Story viewed{Colors.END}")
        time.sleep(1)
    
    def profile_view(self):
        self.show_header()
        print(f"{Colors.MAGENTA}{Colors.BOLD}👤 MY PROFILE{Colors.END}")
        print()
        
        user = self.current_user
        persona = user.get('persona', {})
        stats = user.get('stats', {})
        
        # Basic info
        print(f"{Colors.BOLD}{user['name']}, {user.get('age', 25)}{Colors.END}")
        print(f"{persona.get('emoji', '🎯')} {persona.get('type', 'undeclared').replace('_', ' ').title()}")
        print()
        
        # Spark Journey
        print(f"{Colors.BOLD}✨ Spark Journey{Colors.END}")
        print("┌─────────────────────────────────────────────────────────────────┐")
        print(f"│ Spark Score: {stats.get('spark_score', 75)}/100                                      │")
        print(f"│ Current Streak: {stats.get('current_streak', 0)} days                                │")
        print(f"│ Total Matches: {stats.get('total_matches', 0)}                                      │")
        print(f"│ Member Since: {stats.get('join_date', '30 days ago')[:10]}                          │")
        print("└─────────────────────────────────────────────────────────────────┘")
        print()
        
        # Badges
        print(f"{Colors.BOLD}🏆 My Badges ({len(user.get('badges', []))}){Colors.END}")
        badges = user.get('badges', [])
        if badges:
            for badge in badges[:5]:
                tier_color = {
                    'bronze': Colors.YELLOW,
                    'silver': Colors.WHITE,
                    'gold': Colors.YELLOW,
                    'platinum': Colors.CYAN
                }.get(badge.get('tier', 'bronze'), Colors.WHITE)
                
                print(f"  {badge['emoji']} {tier_color}{badge['name']}{Colors.END} - {badge.get('tier', 'bronze').title()}")
        else:
            print(f"  {Colors.GRAY}No badges earned yet{Colors.END}")
        
        print()
        print("Actions:")
        print("1) Edit Profile")
        print("2) View Badge Progress")
        print("3) Persona Quiz")
        print("4) Back to menu")
        
        action = input("Choice: ")
        
        if action == '1':
            print(f"{Colors.GRAY}Edit profile feature...{Colors.END}")
            time.sleep(1)
        elif action == '2':
            self.view_badge_progress()
        elif action == '3':
            self.persona_quiz()
    
    def view_badge_progress(self):
        self.show_header()
        print(f"{Colors.YELLOW}{Colors.BOLD}🏆 BADGE PROGRESS{Colors.END}")
        print()
        
        # Show some badge progress
        print("Your badge journey:")
        print()
        
        progress_badges = [
            {'name': 'Quick Responder', 'progress': 75, 'next': 'Respond to 5 more messages'},
            {'name': 'Streak Master', 'progress': 60, 'next': 'Maintain streak for 3 more days'},
            {'name': 'Social Butterfly', 'progress': 90, 'next': 'Follow 2 more people'}
        ]
        
        for badge in progress_badges:
            filled = int(badge['progress'] / 10)
            empty = 10 - filled
            bar = f"[{'█' * filled}{'░' * empty}]"
            print(f"{badge['name']}")
            print(f"{bar} {badge['progress']}%")
            print(f"{Colors.GRAY}Next: {badge['next']}{Colors.END}")
            print()
        
        input("Press Enter to continue...")
    
    def persona_quiz(self):
        self.show_header()
        print(f"{Colors.MAGENTA}{Colors.BOLD}✨ PERSONA QUIZ{Colors.END}")
        print()
        
        print("Answer a few questions to discover your dating persona!")
        print()
        
        questions = [
            {
                'q': "Ideal first date?",
                'options': [
                    "Skydiving or adventure sport",
                    "Coffee and deep conversation",
                    "Party or social event",
                    "Beach picnic"
                ]
            },
            {
                'q': "What matters most?",
                'options': [
                    "Excitement and new experiences",
                    "Goals and ambition",
                    "Social connections",
                    "Peace and happiness"
                ]
            }
        ]
        
        answers = []
        for i, q in enumerate(questions):
            print(f"Q{i+1}: {q['q']}")
            for j, opt in enumerate(q['options']):
                print(f"  {j+1}) {opt}")
            
            ans = input("Your answer (1-4): ")
            answers.append(ans)
            print()
        
        # Simulate result
        personas = ['thrill_chaser', 'focus_flame', 'spark_connector', 'easy_breezy']
        result = random.choice(personas)
        
        print(f"{Colors.GREEN}Your persona: {result.replace('_', ' ').title()}!{Colors.END}")
        self.log_action('persona_quiz_completed', {'result': result})
        input("\nPress Enter to continue...")
    
    def pepper_store(self):
        self.show_header()
        print(f"{Colors.YELLOW}{Colors.BOLD}🌶️  PEPPER STORE{Colors.END}")
        print()
        print(f"Current Balance: {Colors.YELLOW}{self.pepper_balance} peppers{Colors.END}")
        print()
        
        packages = [
            {'name': 'Starter Pack', 'peppers': 10, 'price': '$2.99'},
            {'name': 'Spicy Bundle', 'peppers': 50, 'price': '$9.99'},
            {'name': 'Fire Sale', 'peppers': 100, 'price': '$16.99'},
            {'name': 'Inferno Pack', 'peppers': 500, 'price': '$69.99'}
        ]
        
        print("Available packages:")
        print()
        print("┌────────────────┬──────────┬─────────┐")
        print("│ Package        │ Peppers  │ Price   │")
        print("├────────────────┼──────────┼─────────┤")
        
        for i, pkg in enumerate(packages):
            print(f"│ {i+1}. {pkg['name']:<11} │ 🌶️  {pkg['peppers']:<5} │ {pkg['price']:<7} │")
        
        print("└────────────────┴──────────┴─────────┘")
        print()
        print("Select package (1-4) or 0 to go back: ", end='')
        
        choice = input()
        if choice in ['1', '2', '3', '4']:
            pkg = packages[int(choice)-1]
            print(f"\n{Colors.GREEN}✓ Simulated purchase of {pkg['name']}!{Colors.END}")
            self.pepper_balance += pkg['peppers']
            self.log_action('pepper_purchase', {'package': pkg['name'], 'amount': pkg['peppers']})
            time.sleep(2)
    
    def settings(self):
        self.show_header()
        print(f"{Colors.GRAY}{Colors.BOLD}⚙️  SETTINGS{Colors.END}")
        print()
        
        print("1) Notifications")
        print("2) Privacy")
        print("3) Account")
        print("4) Help & Support")
        print("5) About")
        print("6) Back to menu")
        
        choice = input("Choice: ")
        
        if choice in ['1', '2', '3', '4', '5']:
            print(f"{Colors.GRAY}Settings section...{Colors.END}")
            self.log_action('settings_accessed', {'section': choice})
            time.sleep(1)
    
    def view_full_profile(self, user: Dict):
        self.show_header()
        print(f"{Colors.BOLD}Full Profile: {user['name']}{Colors.END}")
        print(f"{Colors.GRAY}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{Colors.END}")
        print()
        
        # All details
        print(f"Age: {user.get('age', 25)}")
        print(f"Location: {user.get('city', 'Unknown')}")
        print(f"Persona: {user['persona']['emoji']} {user['persona']['type'].replace('_', ' ').title()}")
        print()
        
        print(f"Bio: {user.get('bio', 'No bio available')}")
        print()
        
        print("Interests:")
        for interest in user.get('interests', ['No interests listed']):
            print(f"  • {interest}")
        print()
        
        input("Press Enter to continue...")
    
    def show_session_report(self):
        self.show_header()
        print(f"{Colors.CYAN}{Colors.BOLD}📊 UAT SESSION REPORT{Colors.END}")
        print()
        
        session_duration = datetime.now() - self.session_start
        
        print(f"Session Duration: {session_duration}")
        print(f"Total Actions: {len(self.session_actions)}")
        print()
        
        # Action breakdown
        action_types = {}
        for action in self.session_actions:
            action_type = action['action']
            action_types[action_type] = action_types.get(action_type, 0) + 1
        
        print("Actions Performed:")
        for action, count in sorted(action_types.items(), key=lambda x: x[1], reverse=True):
            print(f"  • {action}: {count}")
        
        print()
        print("Save full report? (y/n): ", end='')
        
        if input().lower() == 'y':
            filename = f"pepper_uat_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
            report = {
                'session_start': self.session_start.isoformat(),
                'session_duration': str(session_duration),
                'user_type': self.current_user.get('id', 'unknown'),
                'actions': self.session_actions,
                'summary': action_types
            }
            
            with open(filename, 'w') as f:
                json.dump(report, f, indent=2)
            
            print(f"{Colors.GREEN}✓ Report saved to {filename}{Colors.END}")
        
        input("\nPress Enter to continue...")
    
    def exit_app(self):
        print()
        print(f"{Colors.YELLOW}Thanks for testing Pepper! 🌶️{Colors.END}")
        print()
        
        # Quick summary
        print("Quick Session Summary:")
        print(f"  • Actions performed: {len(self.session_actions)}")
        print(f"  • Peppers balance: {self.pepper_balance}")
        print(f"  • Following: {len(self.following)} users")
        
        print()
        print("Would you like to save a session report? (y/n): ", end='')
        
        if input().lower() == 'y':
            self.show_session_report()
        
        sys.exit(0)
    
    def run(self):
        """Main application loop"""
        while True:
            if self.current_screen == 'login':
                self.login_screen()
            elif self.current_screen == 'main_menu':
                self.main_menu()
            else:
                # Fallback to main menu
                self.current_screen = 'main_menu'


if __name__ == '__main__':
    # Check if mock data exists
    mock_data_path = '/home/chris/Pepper/demo/mock-data/pepper_mock_data.json'
    
    if not os.path.exists(mock_data_path):
        print("Generating mock data...")
        # Generate mock data first
        os.system('cd /home/chris/Pepper/demo/mock-data && python3 generator.py')
    
    # Run the app
    app = PepperUATApp(mock_data_path)
    
    try:
        app.run()
    except KeyboardInterrupt:
        print(f"\n{Colors.YELLOW}Session interrupted. Goodbye! 🌶️{Colors.END}\n")
        sys.exit(0)