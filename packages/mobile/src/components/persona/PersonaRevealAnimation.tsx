import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Dimensions,
  Modal,
  TouchableOpacity,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import LottieView from 'lottie-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { PersonaBadge } from '../badges/PersonaBadge';
import type { PersonaType } from '@pepper/shared/types';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface Props {
  previousPersona: PersonaType;
  newPersona: PersonaType;
  visible: boolean;
  onComplete: () => void;
}

const PERSONA_ANIMATIONS = {
  thrill_chaser: require('../../assets/lottie/thrill-chaser.json'),
  focus_flame: require('../../assets/lottie/focus-flame.json'),
  spark_connector: require('../../assets/lottie/spark-connector.json'),
  easy_breezy: require('../../assets/lottie/easy-breezy.json'),
  steady_anchor: require('../../assets/lottie/steady-anchor.json'),
  plan_flare: require('../../assets/lottie/plan-flare.json'),
};

const PERSONA_MESSAGES = {
  thrill_chaser: "You're always up for an adventure! Your spontaneous spirit attracts exciting connections.",
  focus_flame: "You know what you want and go after it! Your determination ignites meaningful relationships.",
  spark_connector: "You bring people together effortlessly! Your social energy creates lasting bonds.",
  easy_breezy: "You go with the flow and keep things light! Your chill vibe attracts authentic connections.",
  steady_anchor: "You provide stability and support! Your reliability builds strong foundations.",
  plan_flare: "You love organizing perfect dates! Your thoughtfulness creates memorable moments.",
};

export function PersonaRevealAnimation({ 
  previousPersona, 
  newPersona, 
  visible, 
  onComplete 
}: Props) {
  const { theme } = useTheme();
  const [stage, setStage] = useState<'evolution' | 'reveal'>('evolution');
  
  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const oldPersonaScale = useRef(new Animated.Value(1)).current;
  const oldPersonaOpacity = useRef(new Animated.Value(1)).current;
  const newPersonaScale = useRef(new Animated.Value(0)).current;
  const particleScale = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const morphProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      startEvolutionAnimation();
    }
  }, [visible]);

  const startEvolutionAnimation = () => {
    setStage('evolution');
    
    // Fade in
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();

    // Evolution sequence
    Animated.sequence([
      // Pulse old persona
      Animated.loop(
        Animated.sequence([
          Animated.timing(oldPersonaScale, {
            toValue: 1.1,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(oldPersonaScale, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
        ]),
        { iterations: 2 }
      ),
      // Morph animation
      Animated.parallel([
        Animated.timing(morphProgress, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(oldPersonaOpacity, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(particleScale, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => {
      setStage('reveal');
      startRevealAnimation();
    });
  };

  const startRevealAnimation = () => {
    // Reset and reveal new persona
    Animated.sequence([
      Animated.parallel([
        Animated.spring(newPersonaScale, {
          toValue: 1.2,
          tension: 20,
          friction: 5,
          useNativeDriver: true,
        }),
        Animated.timing(particleScale, {
          toValue: 1.5,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
      Animated.spring(newPersonaScale, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }),
      Animated.timing(textOpacity, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleComplete = () => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start(() => {
      onComplete();
    });
  };

  const renderEvolutionStage = () => (
    <View style={styles.evolutionContainer}>
      <Text style={styles.evolutionText}>Your persona is evolving...</Text>
      
      <View style={styles.personaTransform}>
        <Animated.View
          style={[
            styles.oldPersona,
            {
              opacity: oldPersonaOpacity,
              transform: [{ scale: oldPersonaScale }],
            },
          ]}
        >
          <PersonaBadge type={previousPersona} size="large" showLabel={false} />
        </Animated.View>

        <Animated.View
          style={[
            styles.morphParticles,
            {
              transform: [{ scale: particleScale }],
              opacity: morphProgress,
            },
          ]}
        >
          <LottieView
            source={require('../../assets/lottie/morph-particles.json')}
            style={styles.particleAnimation}
            autoPlay
            loop
          />
        </Animated.View>
      </View>
    </View>
  );

  const renderRevealStage = () => (
    <View style={styles.revealContainer}>
      <Animated.View
        style={[
          styles.newPersona,
          {
            transform: [{ scale: newPersonaScale }],
          },
        ]}
      >
        <PersonaBadge type={newPersona} size="large" showLabel={false} />
        
        {/* Sparkle overlay */}
        <Animated.View
          style={[
            styles.sparkleOverlay,
            {
              transform: [{ scale: particleScale }],
            },
          ]}
        >
          <LottieView
            source={require('../../assets/lottie/sparkles.json')}
            style={styles.sparkleAnimation}
            autoPlay
            loop
          />
        </Animated.View>
      </Animated.View>

      <Animated.View
        style={[
          styles.revealContent,
          { opacity: textOpacity },
        ]}
      >
        <Text style={styles.congratsText}>Persona Evolution Complete! ✨</Text>
        <Text style={styles.newPersonaName}>
          You're now a <PersonaBadge type={newPersona} size="medium" />
        </Text>
        <Text style={styles.personaDescription}>
          {PERSONA_MESSAGES[newPersona]}
        </Text>

        <TouchableOpacity
          style={[styles.continueButton, { backgroundColor: theme.colors.primary }]}
          onPress={handleComplete}
        >
          <Text style={styles.continueText}>Continue Your Journey</Text>
          <Ionicons name="arrow-forward" size={20} color="white" />
        </TouchableOpacity>
      </Animated.View>
    </View>
  );

  if (!visible) return null;

  return (
    <Modal transparent visible animationType="none">
      <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
        <BlurView intensity={90} style={StyleSheet.absoluteFillObject} />
        
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.5)', 'transparent']}
          style={styles.gradientBackground}
        />

        {stage === 'evolution' ? renderEvolutionStage() : renderRevealStage()}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradientBackground: {
    ...StyleSheet.absoluteFillObject,
  },
  evolutionContainer: {
    alignItems: 'center',
  },
  evolutionText: {
    fontSize: 24,
    fontWeight: '600',
    color: 'white',
    marginBottom: 40,
  },
  personaTransform: {
    width: 200,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  oldPersona: {
    position: 'absolute',
  },
  morphParticles: {
    position: 'absolute',
    width: 300,
    height: 300,
  },
  particleAnimation: {
    width: '100%',
    height: '100%',
  },
  revealContainer: {
    alignItems: 'center',
  },
  newPersona: {
    marginBottom: 40,
    position: 'relative',
  },
  sparkleOverlay: {
    position: 'absolute',
    width: 200,
    height: 200,
    top: -50,
    left: -50,
  },
  sparkleAnimation: {
    width: '100%',
    height: '100%',
  },
  revealContent: {
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  congratsText: {
    fontSize: 28,
    fontWeight: '700',
    color: 'white',
    marginBottom: 20,
    textAlign: 'center',
  },
  newPersonaName: {
    fontSize: 20,
    color: 'white',
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  personaDescription: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.9)',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 32,
  },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    gap: 8,
  },
  continueText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
});