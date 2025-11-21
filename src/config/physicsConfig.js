export const physicsConfig = {
    // Swimmer Base Stats
    baseSpeed: 70,
    maxMomentum: 6.5, // Reduced from 150 to cap maximum speed (based on original Swimmer.js)
    momentumDecay: 4, // Increased from 30 for faster momentum loss (based on original Swimmer.js)

    // Momentum Gain
    momentumGainBase: 1.5, // Reduced from 40 to slow progression (based on original Swimmer.js)
    momentumGainBonus: 0.5, // Bonus for good timing
    momentumGainPenalty: 8, // Penalty for wrong key (from original Swimmer.js)

    // Timing Windows (ms)
    timingExcellentMin: 250,
    timingExcellentMax: 700,

    // Speed Multipliers
    strokeMultipliers: {
        freestyle: 1.0,
        butterfly: 0.9,
        breaststroke: 0.8,
        backstroke: 0.7
    },

    // Dive Settings
    diveBaseMomentum: 6, // Slightly increased from 50 -> 6 to give better start momentum (based on original Swimmer.js logic)
    diveDecayRate: 0.025,

    // AI Settings
    aiSpeedBase: 100,
    aiSkillMin: 1.2, // 120%
    aiSkillMax: 1.6  // 160%
};
