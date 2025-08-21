# Pepper Dating App - UAT Test Scenarios

## Overview
This document outlines test scenarios for User Acceptance Testing of the Pepper Dating App. Each scenario covers specific user journeys and features.

## Test Accounts

### 1. New User (newuser@test.com)
- **Purpose**: Test onboarding and first-time user experience
- **Initial State**: No badges, no matches, no persona
- **Pepper Balance**: 25 (starter amount)

### 2. Active User (active@test.com)  
- **Purpose**: Test regular daily usage patterns
- **Initial State**: 47 matches, 7-day streak, multiple badges
- **Pepper Balance**: 25

### 3. Premium User (premium@test.com)
- **Purpose**: Test premium features and high pepper balance
- **Initial State**: All features unlocked, high engagement
- **Pepper Balance**: 500

### 4. Inactive User (inactive@test.com)
- **Purpose**: Test re-engagement and cooled streaks
- **Initial State**: 30 days inactive, cooled streaks
- **Pepper Balance**: 15

---

## Test Scenarios

### Scenario 1: New User Onboarding
**Objective**: Verify smooth onboarding experience

**Steps**:
1. Login as New User
2. Complete profile setup
3. Take persona quiz
4. View coaching bubbles
5. Browse Discovery Feed
6. Follow first user
7. Check Dating Pool

**Expected Results**:
- Coaching appears for each new feature
- Persona assigned after quiz
- First badge earned ("Welcome to Pepper")
- Dating Pool populated after following

**Key Metrics**:
- Time to first follow
- Onboarding completion rate
- Feature discovery

---

### Scenario 2: Daily Engagement Flow
**Objective**: Test typical daily user behavior

**Steps**:
1. Login as Active User
2. Check Dates Inbox for new messages
3. Respond to maintain streaks
4. Browse Discovery Feed (5 profiles)
5. Send 1 Spice message
6. Check Dating Pool for new posts
7. Like and comment on posts
8. View stories
9. Check badge progress

**Expected Results**:
- Streaks maintained/increased
- Pepper balance decreased by 1
- New badge progress
- Smooth navigation between features

**Key Metrics**:
- Time spent in app
- Features used
- Engagement actions

---

### Scenario 3: Pepper Economy Testing
**Objective**: Verify pepper purchase and spending flows

**Steps**:
1. Login as any user
2. Check current pepper balance
3. Attempt to send Spice message with insufficient peppers
4. Navigate to Pepper Store
5. "Purchase" pepper package
6. Send Spice message successfully
7. Track 72-hour refund (simulated)

**Expected Results**:
- Clear insufficient pepper messaging
- Smooth store navigation
- Balance updates immediately
- Refund policy clearly stated

**Key Metrics**:
- Purchase completion rate
- Pepper spending patterns

---

### Scenario 4: Streak Management
**Objective**: Test streak mechanics and notifications

**Steps**:
1. Login as Active User
2. Check current streaks in Dates Inbox
3. Send message to maintain streak
4. View cooled streaks
5. Check streak badges
6. View streak milestones

**Expected Results**:
- Clear streak indicators (🔥 active, ❄️ cooled)
- Streak count accurate
- Milestone celebrations at 7, 14, 30 days

**Key Metrics**:
- Streak maintenance rate
- Re-engagement with cooled streaks

---

### Scenario 5: Discovery & Matching
**Objective**: Test discovery algorithm and matching flow

**Steps**:
1. Browse 10 profiles in Discovery
2. Use different actions:
   - Enter Pool (3 users)
   - Spice Up (1 user)
   - Skip (6 users)
3. Check Dating Pool for new content
4. Review followed users' posts

**Expected Results**:
- Diverse profile recommendations
- Smooth action feedback
- Dating Pool updates immediately
- No duplicate profiles

**Key Metrics**:
- Follow rate
- Spice message rate
- Profile diversity

---

### Scenario 6: Profile & Badges
**Objective**: Test profile completeness and badge system

**Steps**:
1. View My Profile
2. Check Spark Score
3. Review earned badges
4. Check badge progress
5. View Spark Journey timeline
6. Update profile information
7. Take persona quiz

**Expected Results**:
- All stats accurate
- Badge progress visible
- Journey milestones tracked
- Persona evolution shown

**Key Metrics**:
- Profile completion rate
- Badge earning rate

---

### Scenario 7: Social Features
**Objective**: Test Dating Pool and Stories

**Steps**:
1. Create a post in Dating Pool
2. Browse and interact with posts
3. View available stories
4. Create own story (simulated)
5. Check engagement metrics

**Expected Results**:
- Post creation smooth
- Like/comment functionality works
- Stories play in sequence
- Engagement tracked

**Key Metrics**:
- Post engagement rate
- Story completion rate

---

### Scenario 8: Re-engagement Flow
**Objective**: Test inactive user return experience

**Steps**:
1. Login as Inactive User
2. View cooled streaks
3. Check missed matches
4. Browse Discovery with "Welcome back" message
5. Re-engage with old matches
6. Check special offers

**Expected Results**:
- Clear indication of time away
- Cooled streaks shown appropriately
- Welcome back incentives
- Easy re-engagement path

**Key Metrics**:
- Re-activation success rate
- Time to first action

---

## Feedback Collection

After each scenario, testers should note:

1. **Usability Issues**
   - Confusing navigation?
   - Unclear features?
   - Missing information?

2. **Performance**
   - Load times
   - Responsiveness
   - Crashes or errors

3. **Feature Satisfaction**
   - Most enjoyed features
   - Least useful features
   - Missing features

4. **Overall Experience**
   - Would you use this app?
   - Would you recommend it?
   - Comparison to competitors

---

## Success Criteria

A scenario passes if:
- All steps can be completed without errors
- Expected results match actual results
- User can accomplish goal within reasonable time
- No critical bugs encountered

## Reporting Issues

When reporting issues, include:
1. Test scenario and step number
2. Expected behavior
3. Actual behavior
4. Screenshots if applicable
5. Severity (Critical/High/Medium/Low)

---

## Post-Test Survey Questions

1. How intuitive was the app navigation? (1-5)
2. How engaging is the pepper/gamification system? (1-5)
3. How likely are you to maintain daily streaks? (1-5)
4. What feature did you like most?
5. What feature needs improvement?
6. Any features you expected but didn't find?
7. Overall satisfaction (1-10)
8. Would you pay for premium features? Which ones?