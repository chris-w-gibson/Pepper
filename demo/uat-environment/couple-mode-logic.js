// Couple Mode Business Logic - Pure Functions for Testing

// Couple Activation Logic (US-057)
export const CoupleActivation = {
  generateInviteCode: () => {
    // Generate 6-digit code
    return Math.floor(100000 + Math.random() * 900000).toString();
  },
  
  validateInviteCode: (code, generatedTime) => {
    // Check if code is valid and within 10 minutes
    const tenMinutes = 10 * 60 * 1000;
    const now = Date.now();
    return now - generatedTime <= tenMinutes;
  },
  
  createCouplePepperBonus: () => {
    return 5; // Each partner gets 5 Couple Peppers on linking
  }
};

// Relationship Health Score Engine (US-058)
export const RelationshipHealthScore = {
  calculate: (metrics) => {
    // RHS = weighted blend of various factors
    const weights = {
      questCompletion: 0.40,  // 40%
      streakDMCount: 0.20,    // 20%
      sharedPosts: 0.15,      // 15%
      responseLatency: 0.15,  // 15%
      dateFrequency: 0.10     // 10%
    };
    
    let score = 0;
    score += (metrics.questCompletionRate || 0) * weights.questCompletion;
    score += Math.min((metrics.dmStreak || 0) / 100, 1) * weights.streakDMCount;
    score += Math.min((metrics.sharedPostsCount || 0) / 10, 1) * weights.sharedPosts;
    score += Math.max(0, 1 - (metrics.avgResponseTime || 24) / 48) * weights.responseLatency;
    score += Math.min((metrics.monthlyDates || 0) / 8, 1) * weights.dateFrequency;
    
    return Math.round(score * 100);
  },
  
  getColorGradient: (score) => {
    if (score >= 85) return '#4CAF50'; // Green
    if (score >= 70) return '#8BC34A'; // Light Green
    if (score >= 55) return '#FFD600'; // Yellow
    if (score >= 40) return '#FF6F00'; // Orange
    return '#9E9E9E'; // Grey
  },
  
  getHealthStatus: (score) => {
    if (score >= 85) return 'Thriving';
    if (score >= 70) return 'Strong';
    if (score >= 55) return 'Growing';
    if (score >= 40) return 'Needs Attention';
    return 'Critical';
  }
};

// Quest System Logic
export const QuestSystem = {
  calculateXPReward: (baseXP, difficulty) => {
    const difficultyMultipliers = {
      easy: 1.0,
      medium: 1.2,
      hard: 1.5
    };
    return Math.round(baseXP * (difficultyMultipliers[difficulty] || 1.0));
  },

  canAcceptQuest: (currentQuest) => {
    return currentQuest === null;
  },

  validateQuestCompletion: (quest, requirements) => {
    const checks = {
      photo: !quest.requiresPhoto || requirements.photoUploaded,
      location: !quest.requiresLocation || requirements.locationVerified,
      partner: !quest.requiresPartnerConfirm || requirements.partnerConfirmed
    };
    
    return Object.values(checks).every(check => check === true);
  },

  generateQuestPool: (date = new Date(), location = null) => {
    const month = date.getUTCMonth();
    const day = date.getUTCDate();
    const quests = [];

    // Seasonal quests
    if (month === 11 && day === 25) { // December 25 (month is 0-indexed)
      quests.push({
        id: 'christmas-special',
        category: 'Seasonal',
        icon: '🎄',
        title: 'Holiday Magic',
        description: 'Decorate together and share hot cocoa while watching holiday movies.',
        xp: 100,
        badges: ['Holiday Spirit'],
        difficulty: 'easy',
        requiresPhoto: true
      });
    }

    if (month === 1 && day === 14) { // February 14 (month is 0-indexed)
      quests.push({
        id: 'valentines-special',
        category: 'Seasonal',
        icon: '💝',
        title: 'Valentine\'s Romance',
        description: 'Plan a romantic surprise for each other.',
        xp: 120,
        badges: ['Romantic'],
        difficulty: 'medium',
        requiresPhoto: true,
        requiresPartnerConfirm: true
      });
    }

    // Location-based quests
    if (location) {
      quests.push({
        id: 'local-explorer',
        category: 'Adventure',
        icon: '📍',
        title: 'Local Explorer',
        description: `Discover a hidden gem within 5 miles of ${location.city || 'your area'}.`,
        xp: 80,
        badges: ['Explorer'],
        difficulty: 'medium',
        requiresLocation: true,
        requiresPhoto: true,
        locationRadius: 5
      });

      quests.push({
        id: 'foodie-adventure',
        category: 'Culinary',
        icon: '🍜',
        title: 'Foodie Adventure',
        description: 'Try a new restaurant together that neither of you have been to.',
        xp: 60,
        badges: ['Foodie'],
        difficulty: 'easy',
        requiresLocation: true,
        requiresPhoto: true
      });
    }

    // Standard quests always available
    quests.push({
      id: 'sunset-seekers',
      category: 'Romance',
      icon: '🌅',
      title: 'Sunset Seekers',
      description: 'Watch the sunset together from a scenic spot.',
      xp: 50,
      badges: ['Romantic'],
      difficulty: 'easy',
      requiresPhoto: true
    });

    quests.push({
      id: 'cook-together',
      category: 'Cozy',
      icon: '👨‍🍳',
      title: 'Chef Duo',
      description: 'Cook a new recipe together from scratch.',
      xp: 70,
      badges: ['Culinary Couple'],
      difficulty: 'medium',
      requiresPhoto: true
    });

    return quests;
  },

  validateLocationQuest: (questLocation, userLocation, radius) => {
    if (!questLocation || !userLocation) return false;
    
    // Simple distance calculation (in real app, use proper geolocation)
    const distance = Math.sqrt(
      Math.pow(questLocation.lat - userLocation.lat, 2) + 
      Math.pow(questLocation.lng - userLocation.lng, 2)
    );
    
    return distance <= radius;
  },
  
  // US-059: Quest Library & Progress
  canAcceptMoreQuests: (activeQuests) => {
    return activeQuests.length < 3; // Max 3 active quests
  },
  
  validateQuestProof: (quest, proof) => {
    if (quest.requiresPhoto && !proof.photoUrl) return false;
    if (quest.requiresPartnerConfirm && !proof.partnerConfirmed) return false;
    return true;
  }
};

// Couple Achievements & Badges (US-061)
export const AchievementSystem = {
  checkMilestones: (coupleStats) => {
    const achievements = [];
    
    // 30-day streak
    if (coupleStats.dmStreak >= 30) {
      achievements.push({
        id: 'streak-30',
        name: '30-Day Streak',
        icon: '🔥',
        description: 'Talked every day for 30 days straight!'
      });
    }
    
    // Adventure Duo
    if (coupleStats.adventureQuestsCompleted >= 10) {
      achievements.push({
        id: 'adventure-duo',
        name: 'Adventure Duo',
        icon: '🗺️',
        description: 'Completed 10 adventure quests together'
      });
    }
    
    // Surprise Master
    if (coupleStats.surpriseQuestsGiven >= 5) {
      achievements.push({
        id: 'surprise-master',
        name: 'Surprise Master',
        icon: '🎁',
        description: 'Surprised your partner 5 times'
      });
    }
    
    // Carolina Crown (Golden Badge)
    if (coupleStats.level >= 5) {
      achievements.push({
        id: 'carolina-crown',
        name: 'Carolina Crown',
        icon: '👑',
        description: 'Reached the highest heat level!',
        isGolden: true
      });
    }
    
    return achievements;
  },
  
  shouldRevokeBadge: (badge, lastEarnedDate) => {
    // Revoke if criteria lapsed > 60 days
    const sixtyDays = 60 * 24 * 60 * 60 * 1000;
    return Date.now() - lastEarnedDate > sixtyDays;
  }
};

// Double-Pepper System (US-064)
export const CouplePepperSystem = {
  calculateQuestReward: (baseReward, isCouple = false) => {
    return isCouple ? baseReward * 2 : baseReward;
  },
  
  validateRedemption: (couplePepperBalance, rewardCost) => {
    return couplePepperBalance >= rewardCost;
  }
};

// Celebration & Push Copy (US-067)
export const NotificationCopy = {
  celebration: [
    "🔥 You reached {level}! Your love is getting spicier!",
    "🎉 Quest complete! You two make an amazing team!",
    "💑 New achievement unlocked: {achievement}!",
    "🌶️ Level up! From {oldLevel} to {newLevel}!"
  ],
  
  questReminder: [
    "🗺️ Don't forget your quest: {questName}",
    "⏰ Quest expires soon! Complete {questName} today",
    "💪 You're so close to finishing {questName}!"
  ],
  
  streakWarning: [
    "⚠️ Your {streak}-day streak is at risk! Message your partner",
    "🔥 Keep the flame alive! Don't lose your streak",
    "💬 Quick! Send a message to maintain your streak"
  ],
  
  getRandomCopy: (category, variables = {}) => {
    const copies = NotificationCopy[category];
    const copy = copies[Math.floor(Math.random() * copies.length)];
    
    // Replace variables in copy
    return Object.entries(variables).reduce((text, [key, value]) => {
      return text.replace(`{${key}}`, value);
    }, copy);
  }
};

// Relationship Metrics Logic
export const RelationshipMetrics = {
  calculateLevel: (xp) => {
    const levels = [
      { threshold: 0, name: 'Mild', peppers: 1 },
      { threshold: 1000, name: 'Jalapeño', peppers: 2 },
      { threshold: 3000, name: 'Habanero', peppers: 3 },
      { threshold: 6000, name: 'Ghost Pepper', peppers: 4 },
      { threshold: 10000, name: 'Carolina Reaper', peppers: 5 }
    ];

    for (let i = levels.length - 1; i >= 0; i--) {
      if (xp >= levels[i].threshold) {
        return levels[i];
      }
    }
    return levels[0];
  },

  calculateLevelProgress: (xp) => {
    const currentLevel = RelationshipMetrics.calculateLevel(xp);
    const levels = [0, 1000, 3000, 6000, 10000, Infinity];
    const currentIndex = currentLevel.peppers - 1;
    
    const currentLevelXP = xp - levels[currentIndex];
    const nextLevelXP = levels[currentIndex + 1] - levels[currentIndex];
    
    return {
      current: currentLevelXP,
      required: nextLevelXP === Infinity ? 0 : nextLevelXP,
      percentage: nextLevelXP === Infinity ? 100 : (currentLevelXP / nextLevelXP) * 100
    };
  },

  calculateChemistry: (metrics) => {
    const weights = {
      communication: 0.3,
      qualityTime: 0.25,
      adventure: 0.25,
      growth: 0.2
    };

    return Math.round(
      metrics.communication * weights.communication +
      metrics.qualityTime * weights.qualityTime +
      metrics.adventure * weights.adventure +
      metrics.growth * weights.growth
    );
  },

  calculateStreak: (lastActiveDate, currentDate = new Date()) => {
    if (!lastActiveDate) return 0;
    
    const last = new Date(lastActiveDate);
    const diffTime = Math.abs(currentDate - last);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    return diffDays <= 1 ? diffDays : 0;
  }
};

// Reward System Logic
export const RewardSystem = {
  canClaimReward: (rewardCost, availablePoints) => {
    return availablePoints >= rewardCost;
  },

  calculatePointsAfterClaim: (currentPoints, rewardCost) => {
    if (!RewardSystem.canClaimReward(rewardCost, currentPoints)) {
      return currentPoints;
    }
    return currentPoints - rewardCost;
  },

  getAvailableRewards: (points) => {
    const allRewards = [
      { id: 'dinner', name: '20% Off Dinner', cost: 200, icon: '🍽️' },
      { id: 'movie', name: 'Movie Night', cost: 300, icon: '🎬' },
      { id: 'spa', name: 'Couples Spa', cost: 500, icon: '💆' },
      { id: 'getaway', name: 'Weekend Getaway', cost: 1000, icon: '✈️' }
    ];

    return allRewards.map(reward => ({
      ...reward,
      available: points >= reward.cost
    }));
  },

  calculateEarnRate: (questsCompleted, streakDays) => {
    const baseRate = 10;
    const questBonus = questsCompleted * 5;
    const streakBonus = Math.min(streakDays * 2, 20);
    
    return baseRate + questBonus + streakBonus;
  }
};

// Leaderboard Logic
export const LeaderboardSystem = {
  calculateRank: (yourXP, allCouples) => {
    const sorted = [...allCouples].sort((a, b) => b.xp - a.xp);
    const higherRankedCount = sorted.filter(couple => couple.xp > yourXP).length;
    return higherRankedCount + 1;
  },

  filterByLocation: (couples, location, radius = 25) => {
    // In a real app, this would use actual geolocation
    return couples.filter(couple => couple.location === location);
  },

  getPercentile: (yourRank, totalCouples) => {
    return Math.round(((totalCouples - yourRank + 1) / totalCouples) * 100);
  }
};

// AI Insights Logic
export const InsightsEngine = {
  analyzeQuestCompletion: (questHistory) => {
    const total = questHistory.length;
    const completed = questHistory.filter(q => q.completed).length;
    const rate = total > 0 ? (completed / total) * 100 : 0;

    return {
      completionRate: Math.round(rate),
      recommendation: rate < 50 ? 'Try easier quests to build momentum!' : 
                     rate > 80 ? 'You\'re doing great! Try some harder challenges.' :
                     'Good progress! Mix in some variety.'
    };
  },

  suggestNextQuest: (completedQuests, availableQuests) => {
    // Find categories not recently attempted
    const recentCategories = completedQuests
      .slice(-5)
      .map(q => q.category);
    
    const suggestions = availableQuests.filter(
      quest => !recentCategories.includes(quest.category)
    );

    return suggestions.length > 0 ? suggestions[0] : availableQuests[0];
  },

  calculateGrowthAreas: (metrics) => {
    const areas = Object.entries(metrics)
      .map(([key, value]) => ({ area: key, score: value }))
      .sort((a, b) => a.score - b.score);

    return {
      weakest: areas[0],
      strongest: areas[areas.length - 1],
      suggestion: `Focus on ${areas[0].area} activities to balance your relationship.`
    };
  }
};