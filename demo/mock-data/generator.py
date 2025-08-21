#!/usr/bin/env python3

import json
import random
import datetime
from typing import List, Dict, Any

# Persona types with characteristics
PERSONAS = {
    'thrill_chaser': {
        'emoji': '🎢',
        'traits': ['adventurous', 'spontaneous', 'energetic'],
        'interests': ['skydiving', 'travel', 'concerts', 'extreme sports', 'nightlife'],
        'bio_templates': [
            "Life's too short for boring dates. Let's go {activity}!",
            "Adrenaline junkie seeking partner in crime 🎯",
            "Say yes to adventures, no to Netflix and chill",
            "Passport always ready. Where to next? ✈️"
        ]
    },
    'focus_flame': {
        'emoji': '🔥',
        'traits': ['ambitious', 'driven', 'goal-oriented'],
        'interests': ['entrepreneurship', 'fitness', 'reading', 'networking', 'investing'],
        'bio_templates': [
            "CEO of my own life. Looking for my co-founder 💼",
            "5am club member. Success is sexy 💪",
            "Building empires and meaningful connections",
            "Motivated by growth, inspired by ambition"
        ]
    },
    'spark_connector': {
        'emoji': '✨',
        'traits': ['social', 'charismatic', 'empathetic'],
        'interests': ['parties', 'volunteering', 'art', 'music festivals', 'community events'],
        'bio_templates': [
            "Bringing people together, one smile at a time 😊",
            "Social butterfly with depth. Let's connect!",
            "Life of the party who also loves deep convos",
            "Making memories and meaningful connections ✨"
        ]
    },
    'easy_breezy': {
        'emoji': '🌊',
        'traits': ['relaxed', 'flexible', 'optimistic'],
        'interests': ['beach', 'yoga', 'coffee', 'hiking', 'photography'],
        'bio_templates': [
            "Going with the flow and loving every moment 🌊",
            "Beach walks > fancy dinners. Keep it simple",
            "Chill vibes only. Drama-free zone 😎",
            "Happiness is a sunset and good company"
        ]
    },
    'steady_anchor': {
        'emoji': '⚓',
        'traits': ['reliable', 'caring', 'traditional'],
        'interests': ['cooking', 'family', 'gardening', 'pets', 'board games'],
        'bio_templates': [
            "Looking for something real and lasting 💑",
            "Family-oriented with a fun side",
            "Loyal, genuine, and ready for commitment",
            "Home is where the heart is. Let's build one together"
        ]
    },
    'plan_flare': {
        'emoji': '📅',
        'traits': ['organized', 'thoughtful', 'creative'],
        'interests': ['planning', 'crafts', 'museums', 'wine tasting', 'themed parties'],
        'bio_templates': [
            "I plan the best dates. Ready to be impressed? 🎯",
            "Organized but never boring. Spontaneity on schedule!",
            "Making every moment count with intention",
            "Life's better with a plan... and someone to share it with"
        ]
    }
}

# Badge templates
BADGES = [
    {'id': 'first_date', 'name': 'First Date', 'emoji': '💘', 'series': 'dating'},
    {'id': 'conv_starter', 'name': 'Conversation Starter', 'emoji': '💬', 'series': 'social'},
    {'id': 'quick_resp', 'name': 'Quick Responder', 'emoji': '⚡', 'series': 'engagement'},
    {'id': 'profile_pro', 'name': 'Profile Pro', 'emoji': '🏆', 'series': 'profile'},
    {'id': 'social_star', 'name': 'Social Star', 'emoji': '⭐', 'series': 'social'},
    {'id': 'streak_legend', 'name': 'Streak Legend', 'emoji': '🔥', 'series': 'engagement'},
    {'id': 'pepper_master', 'name': 'Pepper Master', 'emoji': '🌶️', 'series': 'economy'},
    {'id': 'match_maker', 'name': 'Match Maker', 'emoji': '💝', 'series': 'dating'},
    {'id': 'story_teller', 'name': 'Story Teller', 'emoji': '📸', 'series': 'content'},
    {'id': 'night_owl', 'name': 'Night Owl', 'emoji': '🦉', 'series': 'activity'},
    {'id': 'early_bird', 'name': 'Early Bird', 'emoji': '🐦', 'series': 'activity'},
    {'id': 'globe_trotter', 'name': 'Globe Trotter', 'emoji': '🌍', 'series': 'lifestyle'},
    {'id': 'foodie', 'name': 'Foodie', 'emoji': '🍕', 'series': 'lifestyle'},
    {'id': 'romantic', 'name': 'Romantic', 'emoji': '🌹', 'series': 'dating'}
]

class MockDataGenerator:
    def __init__(self):
        self.generated_users = []
        self.generated_chats = []
        self.generated_posts = []
        self.generated_stories = []
        
    def generate_user_profile(self, user_id: int) -> Dict[str, Any]:
        """Generate a complete user profile with persona and badges"""
        gender = random.choice(['male', 'female'])
        # Generate random first names without external library
        male_names = ['James', 'John', 'Robert', 'Michael', 'William', 'David', 'Richard', 'Joseph', 'Thomas', 'Mark', 'Daniel', 'Paul', 'Christopher', 'Kevin', 'Brian', 'Steven', 'Andrew', 'Kenneth', 'Joshua', 'George']
        female_names = ['Mary', 'Patricia', 'Jennifer', 'Linda', 'Elizabeth', 'Barbara', 'Susan', 'Jessica', 'Sarah', 'Karen', 'Nancy', 'Lisa', 'Betty', 'Helen', 'Sandra', 'Donna', 'Carol', 'Ruth', 'Sharon', 'Michelle']
        first_name = random.choice(male_names if gender == 'male' else female_names)
        age = random.randint(22, 35)
        persona_type = random.choice(list(PERSONAS.keys()))
        persona = PERSONAS[persona_type]
        
        # Generate bio based on persona
        bio_template = random.choice(persona['bio_templates'])
        activity = random.choice(['bungee jumping', 'salsa dancing', 'wine tasting', 'hiking'])
        bio = bio_template.format(activity=activity)
        
        # Generate location
        cities = ['New York', 'Los Angeles', 'Chicago', 'Austin', 'Seattle', 'Miami', 'Denver', 'Portland']
        city = random.choice(cities)
        
        # Generate interests based on persona
        interests = random.sample(persona['interests'], k=random.randint(3, 5))
        
        # Generate badges with progression
        user_badges = []
        num_badges = random.randint(2, 8)
        selected_badges = random.sample(BADGES, k=num_badges)
        
        for badge in selected_badges:
            tier = random.choice(['bronze', 'silver', 'gold', 'platinum'])
            progress = 100 if tier != 'bronze' else random.randint(20, 100)
            user_badges.append({
                'id': badge['id'],
                'name': badge['name'],
                'emoji': badge['emoji'],
                'tier': tier,
                'progress': progress,
                'earned_at': self._random_past_date(days=90)
            })
        
        # Generate stats
        profile = {
            'id': f'user_{user_id}',
            'name': first_name,
            'age': age,
            'gender': gender,
            'city': city,
            'bio': bio,
            'persona': {
                'type': persona_type,
                'emoji': persona['emoji'],
                'traits': persona['traits'],
                'evolution_stage': random.randint(1, 5),
                'next_evolution': random.randint(20, 80)
            },
            'interests': interests,
            'photos': self._generate_photo_urls(gender, 3, 6),
            'badges': user_badges,
            'stats': {
                'spark_score': random.randint(60, 95),
                'total_matches': random.randint(10, 150),
                'total_dates': random.randint(2, 30),
                'current_streak': random.randint(0, 45),
                'longest_streak': random.randint(7, 90),
                'peppers_earned': random.randint(50, 500),
                'response_time': round(random.uniform(0.5, 24), 1),
                'join_date': self._random_past_date(days=365)
            },
            'verification': {
                'verified': random.random() > 0.3,
                'photo_verified': random.random() > 0.5
            },
            'activity': {
                'last_active': self._random_past_date(hours=48),
                'is_online': random.random() > 0.7
            },
            'preferences': {
                'age_range': [age - 5, age + 5],
                'distance': random.choice([5, 10, 25, 50]),
                'looking_for': random.choice(['relationship', 'dating', 'friends', 'not_sure'])
            }
        }
        
        self.generated_users.append(profile)
        return profile
    
    def generate_chat_conversation(self, user1: Dict, user2: Dict, match_id: str) -> Dict[str, Any]:
        """Generate realistic chat conversation between two users"""
        messages = []
        num_messages = random.randint(5, 30)
        current_time = datetime.datetime.now()
        
        # Chat openers based on personas
        openers = {
            'thrill_chaser': ["Ready for an adventure?", "What's the craziest thing you've done?"],
            'focus_flame': ["What drives you?", "Tell me about your goals"],
            'spark_connector': ["Your energy is amazing!", "We should definitely meet up!"],
            'easy_breezy': ["Hey there! How's your day going?", "Love your vibe 😊"],
            'steady_anchor': ["Hi! I really liked your profile", "What are you looking for here?"],
            'plan_flare': ["I have the perfect date idea for us!", "Ever been to [place]?"]
        }
        
        # Generate conversation
        for i in range(num_messages):
            sender = user1 if i % 2 == 0 else user2
            receiver = user2 if i % 2 == 0 else user1
            
            if i == 0:
                # Opening message
                text = random.choice(openers.get(sender['persona']['type'], ["Hey! How are you?"]))
            else:
                # Generate contextual response
                text = self._generate_message_text(sender['persona']['type'])
            
            message_time = current_time - datetime.timedelta(
                hours=random.randint(1, 72),
                minutes=random.randint(0, 59)
            )
            
            messages.append({
                'id': f'msg_{match_id}_{i}',
                'sender_id': sender['id'],
                'receiver_id': receiver['id'],
                'text': text,
                'timestamp': message_time.isoformat(),
                'read': random.random() > 0.3,
                'type': 'text'
            })
        
        # Calculate streak
        last_msg_time = datetime.datetime.fromisoformat(messages[-1]['timestamp'])
        time_diff = current_time - last_msg_time
        is_active = time_diff.total_seconds() < 86400  # Active if messaged within 24h
        
        streak_count = random.randint(0, 30) if is_active else 0
        cooled_streak = 0 if is_active else random.randint(3, 21)
        
        chat = {
            'id': f'chat_{match_id}',
            'match_id': match_id,
            'participants': [user1['id'], user2['id']],
            'messages': messages,
            'created_at': messages[0]['timestamp'],
            'last_message': messages[-1],
            'unread_count': sum(1 for m in messages[-5:] if not m['read'] and m['receiver_id'] == user1['id']),
            'streak': {
                'count': streak_count,
                'is_active': is_active,
                'cooled_count': cooled_streak
            }
        }
        
        self.generated_chats.append(chat)
        return chat
    
    def generate_dating_pool_post(self, user: Dict) -> Dict[str, Any]:
        """Generate social media style post for dating pool"""
        post_types = ['photo', 'thought', 'question', 'activity']
        post_type = random.choice(post_types)
        
        # Generate content based on persona
        content_templates = {
            'thrill_chaser': {
                'photo': ["Just conquered {activity}! Who's next? 🎯", "Adventures are better shared 🌄"],
                'thought': ["Life begins at the end of your comfort zone", "Collecting moments, not things"],
                'question': ["What's on your bucket list?", "Sunrise hike tomorrow, who's in?"],
                'activity': ["Just booked tickets to {destination}!", "Training for a marathon 🏃"]
            },
            'focus_flame': {
                'photo': ["Grinding at the gym 💪", "Office views from the top floor 🏢"],
                'thought': ["Success is a mindset", "Your network is your net worth"],
                'question': ["What's your biggest goal this year?", "Coffee or tea for productivity?"],
                'activity': ["Closing another deal 📈", "Early morning workout complete ✅"]
            },
            'spark_connector': {
                'photo': ["Amazing time at {event}! 🎉", "Making memories with amazing people"],
                'thought': ["Energy is contagious, spread the good vibes", "Life's about connections"],
                'question': ["Who's up for karaoke tonight?", "Best happy hour spots?"],
                'activity': ["Organizing a beach cleanup this weekend!", "Art gallery opening tonight 🎨"]
            },
            'easy_breezy': {
                'photo': ["Beach day vibes 🏖️", "Coffee and contemplation ☕"],
                'thought': ["Happiness is a choice", "Simple pleasures are the best"],
                'question': ["Favorite chill Sunday activity?", "Beach or mountains?"],
                'activity': ["Yoga by the water this morning 🧘", "Found the cutest coffee shop!"]
            },
            'steady_anchor': {
                'photo': ["Sunday dinner prep 👨‍🍳", "Garden is blooming 🌻"],
                'thought': ["Home is where love resides", "Quality over quantity always"],
                'question': ["What's your comfort food?", "Dog person or cat person?"],
                'activity': ["Baking cookies for the neighbors 🍪", "Game night at my place!"]
            },
            'plan_flare': {
                'photo': ["Perfectly planned picnic 🧺", "DIY project complete!"],
                'thought': ["Details make the difference", "Planning is my love language"],
                'question': ["Dream date ideas?", "Favorite themed party?"],
                'activity': ["Organizing a wine and paint night 🎨", "Escape room anyone?"]
            }
        }
        
        persona_content = content_templates[user['persona']['type']][post_type]
        content = random.choice(persona_content)
        
        # Add placeholders
        content = content.format(
            activity=random.choice(['mountain biking', 'rock climbing', 'surfing']),
            destination=random.choice(['Bali', 'Tokyo', 'Iceland', 'Peru']),
            event=random.choice(['music festival', 'art show', 'food festival'])
        )
        
        post = {
            'id': f'post_{random.randint(10000, 99999)}',
            'user_id': user['id'],
            'user': {
                'id': user['id'],
                'name': user['name'],
                'photo': user['photos'][0],
                'persona': user['persona']['type'],
                'verified': user['verification']['verified']
            },
            'type': post_type,
            'content': content,
            'media': user['photos'][1] if post_type == 'photo' else None,
            'created_at': self._random_past_date(hours=72),
            'engagement': {
                'likes': random.randint(5, 50),
                'comments': random.randint(0, 15),
                'is_liked': random.random() > 0.5
            },
            'comments': self._generate_comments(random.randint(0, 3))
        }
        
        self.generated_posts.append(post)
        return post
    
    def generate_story(self, user: Dict) -> Dict[str, Any]:
        """Generate story content"""
        story_items = []
        num_items = random.randint(1, 5)
        
        for i in range(num_items):
            item_type = random.choice(['photo', 'video'])
            story_items.append({
                'id': f'story_item_{random.randint(10000, 99999)}',
                'type': item_type,
                'url': user['photos'][i % len(user['photos'])],
                'caption': self._generate_lorem_sentence() if random.random() > 0.5 else None,
                'created_at': self._random_past_date(hours=24),
                'duration': 15 if item_type == 'video' else 5,
                'views': random.randint(10, 100)
            })
        
        story = {
            'id': f'story_{user["id"]}',
            'user_id': user['id'],
            'user': {
                'id': user['id'],
                'name': user['name'],
                'photo': user['photos'][0]
            },
            'items': story_items,
            'created_at': story_items[0]['created_at'],
            'expires_at': (datetime.datetime.now() + datetime.timedelta(hours=24)).isoformat(),
            'is_seen': random.random() > 0.7
        }
        
        self.generated_stories.append(story)
        return story
    
    def _generate_photo_urls(self, gender: str, min_photos: int, max_photos: int) -> List[str]:
        """Generate placeholder photo URLs"""
        num_photos = random.randint(min_photos, max_photos)
        photos = []
        for i in range(num_photos):
            seed = random.randint(1, 1000)
            photos.append(f"https://randomuser.me/api/portraits/{gender}/{seed}.jpg")
        return photos
    
    def _generate_message_text(self, persona_type: str) -> str:
        """Generate contextual message based on persona"""
        message_templates = {
            'thrill_chaser': [
                "That sounds amazing! When can we do it?",
                "I'm always up for trying something new",
                "Let's make it happen! I'm free this weekend"
            ],
            'focus_flame': [
                "I appreciate your ambition",
                "What are your career goals?",
                "Success is attractive, tell me more"
            ],
            'spark_connector': [
                "You seem like such a fun person!",
                "We should definitely hang out",
                "I know the perfect place for us to meet"
            ],
            'easy_breezy': [
                "Sounds chill, I'm down",
                "No pressure, just good vibes",
                "Let's keep it simple and fun"
            ],
            'steady_anchor': [
                "I'd love to get to know you better",
                "What are you looking for in a relationship?",
                "Family is really important to me too"
            ],
            'plan_flare': [
                "I have the perfect date idea!",
                "How about dinner at 7? I know a great place",
                "I've planned something special for us"
            ]
        }
        
        return random.choice(message_templates.get(persona_type, ["Hey, how's it going?"]))
    
    def _generate_comments(self, count: int) -> List[Dict]:
        """Generate post comments"""
        comments = []
        comment_templates = [
            "Love this! 😍",
            "So true!",
            "Count me in!",
            "This is amazing",
            "Totally agree",
            "Let's do it!",
            "❤️❤️❤️"
        ]
        
        for i in range(count):
            comments.append({
                'id': f'comment_{random.randint(10000, 99999)}',
                'user': {
                    'name': random.choice(['Alex', 'Sam', 'Jordan', 'Taylor', 'Casey', 'Morgan', 'Jamie', 'Riley']),
                    'photo': f"https://randomuser.me/api/portraits/lego/{random.randint(1, 9)}.jpg"
                },
                'text': random.choice(comment_templates),
                'timestamp': self._random_past_date(hours=24)
            })
        
        return comments
    
    def _random_past_date(self, days: int = 0, hours: int = 0) -> str:
        """Generate random past date"""
        max_seconds = (days * 86400) + (hours * 3600)
        seconds_ago = random.randint(0, max_seconds)
        date = datetime.datetime.now() - datetime.timedelta(seconds=seconds_ago)
        return date.isoformat()
    
    def generate_complete_dataset(self, num_users: int = 100) -> Dict[str, Any]:
        """Generate complete mock dataset for testing"""
        print(f"Generating {num_users} user profiles...")
        
        # Generate users
        for i in range(num_users):
            self.generate_user_profile(i)
        
        print(f"Generated {len(self.generated_users)} users")
        
        # Generate matches and chats
        print("Generating matches and conversations...")
        num_matches = min(num_users * 3, 200)
        for i in range(num_matches):
            user1 = random.choice(self.generated_users)
            user2 = random.choice([u for u in self.generated_users if u['id'] != user1['id']])
            match_id = f"match_{i}"
            self.generate_chat_conversation(user1, user2, match_id)
        
        print(f"Generated {len(self.generated_chats)} conversations")
        
        # Generate dating pool posts
        print("Generating dating pool posts...")
        num_posts = min(num_users * 2, 150)
        for i in range(num_posts):
            user = random.choice(self.generated_users)
            self.generate_dating_pool_post(user)
        
        print(f"Generated {len(self.generated_posts)} posts")
        
        # Generate stories
        print("Generating stories...")
        active_users = random.sample(self.generated_users, k=min(30, num_users))
        for user in active_users:
            self.generate_story(user)
        
        print(f"Generated {len(self.generated_stories)} stories")
        
        # Create complete dataset
        dataset = {
            'metadata': {
                'generated_at': datetime.datetime.now().isoformat(),
                'version': '1.0',
                'counts': {
                    'users': len(self.generated_users),
                    'chats': len(self.generated_chats),
                    'posts': len(self.generated_posts),
                    'stories': len(self.generated_stories)
                }
            },
            'users': self.generated_users,
            'chats': self.generated_chats,
            'posts': self.generated_posts,
            'stories': self.generated_stories,
            'test_accounts': self._create_test_accounts()
        }
        
        return dataset
    
    def _create_test_accounts(self) -> List[Dict]:
        """Create specific test accounts for different scenarios"""
        test_accounts = [
            {
                'email': 'newuser@test.com',
                'password': 'test123',
                'scenario': 'new_user',
                'description': 'Brand new user - onboarding flow'
            },
            {
                'email': 'active@test.com',
                'password': 'test123',
                'scenario': 'active_user',
                'description': 'Active user with matches and streaks'
            },
            {
                'email': 'premium@test.com',
                'password': 'test123',
                'scenario': 'premium_user',
                'description': 'Premium user with high pepper balance'
            },
            {
                'email': 'inactive@test.com',
                'password': 'test123',
                'scenario': 'inactive_user',
                'description': 'Returning user with cooled streaks'
            }
        ]
        return test_accounts
    
    def _generate_lorem_sentence(self) -> str:
        """Generate a random sentence without external library"""
        templates = [
            "Living my best life at the beach today!",
            "Coffee and contemplation on this beautiful morning.",
            "Just finished an amazing workout!",
            "Exploring new places and making memories.",
            "Grateful for all the amazing people in my life.",
            "Taking a moment to appreciate the sunset.",
            "Adventure is out there, just need to find it!",
            "Working on becoming the best version of myself.",
            "Life is about the journey, not the destination.",
            "Finding joy in the simple moments."
        ]
        return random.choice(templates)

if __name__ == '__main__':
    generator = MockDataGenerator()
    dataset = generator.generate_complete_dataset(num_users=50)
    
    # Save to file
    with open('pepper_mock_data.json', 'w') as f:
        json.dump(dataset, f, indent=2)
    
    print(f"\nMock data generated successfully!")
    print(f"Saved to: pepper_mock_data.json")
    print(f"\nDataset summary:")
    print(json.dumps(dataset['metadata'], indent=2))