// Competitive Features Business Logic - Pure Functions for Testing

// EPIC-010: Weekly XP Sprint
export const WeeklyXPSprint = {
  calculateSprintWindow: (date = new Date()) => {
    const startOfWeek = new Date(date);
    startOfWeek.setUTCHours(0, 0, 0, 0);
    const day = startOfWeek.getUTCDay();
    const diff = day === 0 ? 6 : day - 1; // Monday = 0
    startOfWeek.setUTCDate(startOfWeek.getUTCDate() - diff);
    
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setUTCDate(endOfWeek.getUTCDate() + 6);
    endOfWeek.setUTCHours(23, 59, 59, 999);
    
    return {
      sprint_start: startOfWeek.toISOString(),
      sprint_end: endOfWeek.toISOString()
    };
  },
  
  canWinAgain: (lastWinDate, currentDate = new Date()) => {
    if (!lastWinDate) return true;
    const fourWeeks = 28 * 24 * 60 * 60 * 1000;
    return currentDate - new Date(lastWinDate) >= fourWeeks;
  },
  
  calculateRankings: (couples) => {
    return couples
      .filter(c => !c.optedOut)
      .sort((a, b) => b.weeklyXP - a.weeklyXP)
      .slice(0, 20)
      .map((couple, index) => ({
        rank: index + 1,
        couple_name: couple.name,
        xp_gain: couple.weeklyXP,
        is_winner: index === 0
      }));
  }
};

// EPIC-011: Live Trivia Duel
export const LiveTriviaDuel = {
  matchCouples: (waitingCouples, maxWaitTime = 60000) => {
    if (waitingCouples.length < 2) return null;
    
    // Sort by heat level for better matching
    const sorted = [...waitingCouples].sort((a, b) => a.heatLevel - b.heatLevel);
    
    // Find best match
    for (let i = 0; i < sorted.length - 1; i++) {
      const couple1 = sorted[i];
      const couple2 = sorted[i + 1];
      
      // Check if they've been waiting too long
      const now = Date.now();
      if (now - couple1.joinedAt > maxWaitTime || now - couple2.joinedAt > maxWaitTime) {
        // Random match if timeout
        return [couple1, couple2];
      }
      
      // Match if heat levels are close
      if (Math.abs(couple1.heatLevel - couple2.heatLevel) <= 1) {
        return [couple1, couple2];
      }
    }
    
    return null;
  },
  
  calculateScore: (answers, timePerQuestion = 10000) => {
    return answers.reduce((score, answer) => {
      if (!answer.correct) return score;
      
      // Base points + time bonus
      const basePoints = 100;
      const timeBonus = Math.max(0, 1 - (answer.responseTime / timePerQuestion)) * 50;
      return score + basePoints + Math.round(timeBonus);
    }, 0);
  },
  
  checkForCheating: (answers, clientIP) => {
    // Check for suspiciously fast answers
    const tooFastAnswers = answers.filter(a => a.responseTime < 500);
    if (tooFastAnswers.length > 3) return true;
    
    // Check for identical timing patterns
    const timings = answers.map(a => a.responseTime);
    const uniqueTimings = new Set(timings);
    if (uniqueTimings.size < timings.length / 2) return true;
    
    return false;
  }
};

// EPIC-012: Fitness Face-Off
export const FitnessFaceOff = {
  aggregateHealthData: (partner1Data, partner2Data) => {
    return {
      totalSteps: (partner1Data.steps || 0) + (partner2Data.steps || 0),
      totalWorkoutMinutes: (partner1Data.workoutMinutes || 0) + (partner2Data.workoutMinutes || 0),
      avgHeartRate: Math.round(
        ((partner1Data.avgHeartRate || 0) + (partner2Data.avgHeartRate || 0)) / 2
      )
    };
  },
  
  calculateProgress: (currentData, goal, daysElapsed, totalDays) => {
    const expectedProgress = (daysElapsed / totalDays) * goal;
    const actualProgress = currentData;
    const percentage = Math.min(100, (actualProgress / goal) * 100);
    
    return {
      current: actualProgress,
      goal: goal,
      percentage: Math.round(percentage),
      onTrack: actualProgress >= expectedProgress,
      projectedTotal: (actualProgress / daysElapsed) * totalDays
    };
  },
  
  determineWinner: (couple1Data, couple2Data, goal) => {
    const couple1Percentage = (couple1Data.totalSteps / goal) * 100;
    const couple2Percentage = (couple2Data.totalSteps / goal) * 100;
    
    if (couple1Percentage === couple2Percentage) {
      return { winner: 'tie', xpReward: 75 };
    }
    
    return couple1Percentage > couple2Percentage
      ? { winner: 'couple1', xpReward: 150 }
      : { winner: 'couple2', xpReward: 150 };
  }
};

// EPIC-013: Restaurant Review Rumble
export const RestaurantReviewRumble = {
  validateReceipt: (ocrData, location, maxDistance = 5) => {
    if (!ocrData.venueName || !ocrData.date) return false;
    
    // Check if date is recent (within 7 days)
    const receiptDate = new Date(ocrData.date);
    const daysSince = (Date.now() - receiptDate) / (1000 * 60 * 60 * 24);
    if (daysSince > 7) return false;
    
    // Check location proximity
    if (location && ocrData.location) {
      const distance = calculateDistance(location, ocrData.location);
      if (distance > maxDistance) return false;
    }
    
    return true;
  },
  
  calculateRumbleScore: (reviewCount, avgRating) => {
    return (reviewCount * 0.8) + (avgRating * 0.2);
  },
  
  getBadgeTier: (uniqueReviews) => {
    if (uniqueReviews >= 30) return { tier: 'Gold', icon: '🥇' };
    if (uniqueReviews >= 15) return { tier: 'Silver', icon: '🥈' };
    if (uniqueReviews >= 5) return { tier: 'Bronze', icon: '🥉' };
    return null;
  }
};

// EPIC-014: Double-Date Quests
export const DoubleDateQuests = {
  createInvite: (fromCoupleId, toCoupleId) => {
    const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);
    
    return {
      inviteCode,
      fromCoupleId,
      toCoupleId,
      expiresAt: expiresAt.toISOString(),
      status: 'pending'
    };
  },
  
  validateCompletion: (submissions) => {
    // All 4 partners must submit
    if (submissions.length !== 4) return false;
    
    // All must have photo proof if required
    const photoRequired = submissions[0].quest.requiresPhoto;
    if (photoRequired && !submissions.every(s => s.photoUrl)) return false;
    
    // All must be marked done
    return submissions.every(s => s.completed);
  },
  
  calculateDoubleXP: (baseXP) => {
    return Math.round(baseXP * 1.5);
  }
};

// EPIC-015: Squad Adventures
export const SquadAdventures = {
  createSquad: (captainCoupleId, squadName) => {
    return {
      id: Math.random().toString(36).substring(2, 10),
      name: squadName,
      captainCoupleId,
      members: [captainCoupleId],
      maxMembers: 4,
      createdAt: new Date().toISOString()
    };
  },
  
  generateMonthlyTheme: (month, year) => {
    const themes = [
      { name: 'Winter Wonderland', icon: '❄️' },
      { name: 'Love & Romance', icon: '💕' },
      { name: 'Spring Awakening', icon: '🌸' },
      { name: 'April Adventures', icon: '🗺️' },
      { name: 'Cinco de Mayo', icon: '🌮' },
      { name: 'Summer Splash', icon: '🏖️' },
      { name: 'Independence Day', icon: '🎆' },
      { name: 'Beach Vibes', icon: '🏄' },
      { name: 'Fall Festival', icon: '🍂' },
      { name: 'Spooky Season', icon: '🎃' },
      { name: 'Gratitude Month', icon: '🦃' },
      { name: 'Holiday Magic', icon: '🎄' }
    ];
    
    return themes[month] || themes[0];
  },
  
  calculateSquadScore: (memberCouples) => {
    return memberCouples.reduce((total, couple) => total + couple.monthlyXP, 0);
  }
};

// EPIC-016: Collaborative Streaks
export const CollaborativeStreaks = {
  checkStreakIntegrity: (submissions, streakLength) => {
    if (submissions.length !== streakLength) return false;
    
    // Check each day has submissions from all participants
    const dayMap = new Map();
    submissions.forEach(sub => {
      const day = new Date(sub.timestamp).toDateString();
      if (!dayMap.has(day)) dayMap.set(day, new Set());
      dayMap.get(day).add(sub.coupleId);
    });
    
    // Each day should have all couples
    const expectedCouples = new Set(submissions.map(s => s.coupleId)).size;
    return Array.from(dayMap.values()).every(couples => couples.size === expectedCouples);
  },
  
  calculateStreakXP: (streakDays) => {
    return 50 * streakDays;
  }
};

// EPIC-017: Pepper Newlywed Quiz
export const PepperNewlywedQuiz = {
  calculateCompatibility: (partner1Answers, partner2Answers) => {
    let matches = 0;
    const totalQuestions = partner1Answers.length;
    
    partner1Answers.forEach((answer1, index) => {
      const answer2 = partner2Answers[index];
      if (answer1.response === answer2.response) {
        matches++;
      }
    });
    
    return {
      matches,
      totalQuestions,
      percentage: Math.round((matches / totalQuestions) * 100),
      qualifiesForBadge: matches >= 8
    };
  },
  
  generateShareCard: (score, coupleNames) => {
    return {
      title: `${coupleNames} scored ${score}% on the Pepper Newlywed Quiz!`,
      subtitle: score >= 80 ? 'Mind-Meld Masters! 🧠💕' : 'Getting to know each other better! 💑',
      dimensions: { width: 1080, height: 1080 }
    };
  }
};

// EPIC-018: Wheel of Dares
export const WheelOfDares = {
  filterDaresByAge: (dares, userAge) => {
    return dares.filter(dare => {
      if (dare.rating === 'Mature' && userAge < 21) return false;
      return true;
    });
  },
  
  spinWheel: (availableDares) => {
    const randomIndex = Math.floor(Math.random() * availableDares.length);
    return availableDares[randomIndex];
  },
  
  calculateRerollCost: (rerollCount) => {
    return Math.min(5, rerollCount + 1); // 1, 2, 3, 4, 5 peppers
  }
};

// EPIC-019: Restaurant Passport League
export const RestaurantPassportLeague = {
  validateCheckIn: (userLocation, venueLocation, maxDistance = 100) => {
    const distance = calculateDistance(userLocation, venueLocation);
    return distance <= maxDistance;
  },
  
  canStampVenue: (lastStampDate, currentDate = new Date()) => {
    if (!lastStampDate) return true;
    const thirtyDays = 30 * 24 * 60 * 60 * 1000;
    return currentDate - new Date(lastStampDate) >= thirtyDays;
  },
  
  getPassportProgress: (stamps) => {
    const total = stamps.length;
    return {
      total,
      bronze: total >= 5,
      silver: total >= 10,
      gold: total >= 25,
      nextMilestone: total < 5 ? 5 : total < 10 ? 10 : total < 25 ? 25 : null
    };
  }
};

// EPIC-020: Gym Alliance Program
export const GymAllianceProgram = {
  validateCheckIn: (scanData, lastCheckIn) => {
    if (!scanData.gymId || !scanData.timestamp) return false;
    
    // Prevent duplicate check-ins within 1 hour
    if (lastCheckIn) {
      const hoursSince = (Date.now() - new Date(lastCheckIn)) / (1000 * 60 * 60);
      if (hoursSince < 1) return false;
    }
    
    return true;
  },
  
  calculateStreakTier: (consecutiveCheckIns) => {
    if (consecutiveCheckIns >= 20) return { tier: 3, name: 'Elite', icon: '🏆' };
    if (consecutiveCheckIns >= 10) return { tier: 2, name: 'Dedicated', icon: '💪' };
    if (consecutiveCheckIns >= 5) return { tier: 1, name: 'Starter', icon: '🌟' };
    return { tier: 0, name: 'None', icon: '' };
  },
  
  checkStreakBreak: (lastCheckIn, currentDate = new Date()) => {
    if (!lastCheckIn) return false;
    const daysSince = (currentDate - new Date(lastCheckIn)) / (1000 * 60 * 60 * 24);
    return daysSince > 7;
  }
};

// EPIC-021: Travel Circuit Challenges
export const TravelCircuitChallenges = {
  verifyLandmarkVisit: (selfie, profilePhoto, location, landmarkLocation) => {
    // Face match threshold
    const faceMatchScore = 0.85; // In real app, use AI service
    
    // Location check
    const distance = calculateDistance(location, landmarkLocation);
    const withinRange = distance <= 150;
    
    return {
      faceMatch: faceMatchScore >= 0.85,
      locationValid: withinRange,
      verified: faceMatchScore >= 0.85 && withinRange
    };
  },
  
  calculateTravelPoints: (landmarks, cities) => {
    const landmarkPoints = landmarks.length * 10;
    const cityBonus = cities.size * 20; // Using Set to ensure unique cities
    return landmarkPoints + cityBonus;
  },
  
  getTravelBadgeTier: (uniqueCities) => {
    if (uniqueCities >= 12) return { tier: 'Gold', icon: '🏅', discount: 15 };
    if (uniqueCities >= 7) return { tier: 'Silver', icon: '🥈', discount: 10 };
    if (uniqueCities >= 3) return { tier: 'Bronze', icon: '🥉', discount: 5 };
    return null;
  }
};

// Helper function for distance calculation
function calculateDistance(loc1, loc2) {
  const R = 6371; // Earth's radius in km
  const dLat = toRad(loc2.lat - loc1.lat);
  const dLon = toRad(loc2.lng - loc1.lng);
  const lat1 = toRad(loc1.lat);
  const lat2 = toRad(loc2.lat);

  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.sin(dLon/2) * Math.sin(dLon/2) * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  const d = R * c;
  
  return d * 1000; // Convert to meters
}

function toRad(deg) {
  return deg * (Math.PI/180);
}