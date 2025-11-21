import { physicsConfig } from '../config/physicsConfig.js';

/**
 * Pure logic class for Swimmer physics and state.
 * Decoupled from Phaser scene and rendering.
 */
export class SwimmerLogic {
    constructor(lane, isPlayer = false, strokeType = 'freestyle', skill = 1.0) {
        this.lane = lane;
        this.isPlayer = isPlayer;
        this.strokeType = strokeType;

        // Physics state
        this.speed = 0;
        this.momentum = 0;
        this.position = 0;
        this.finished = false;
        this.finishTime = 0;

        // Input state
        this.hasDived = false;
        this.lastStrokeTime = 0;
        this.strokeCount = 0;
        this.expectedNextKey = 'left';

        // Multipliers and Bonuses
        this.diveBonus = 1.0;
        this.speedPenaltyTimer = 0;
        this.speedPenaltyMultiplier = 1.0;
        this.frequencySpeedMultiplier = 1.0;
        this.clickRateMultiplier = 1.0;

        // Statistics
        this.missTapCount = 0;
        this.totalTapCount = 0;
        this.clickHistory = [];
        this.recentClickTimes = [];

        // AI
        this.aiSkill = skill;
        this.aiRhythmTimer = 0;
        this.aiStrokeInterval = (Math.random() * 0.4) + 0.8; // 0.8 - 1.2 roughly
    }

    update(time, delta) {
        if (this.finished) return;

        if (this.isPlayer) {
            this.updatePlayerPhysics(time, delta);
        } else {
            this.updateAIPhysics(time, delta);
        }

        // Update position
        this.position += this.speed * (delta / 1000);
    }

    updatePlayerPhysics(time, delta) {
        if (!this.hasDived) {
            this.speed = 0;
            this.momentum = 0;
            return;
        }

        // Update multipliers
        this.updateClickFrequency(time);

        // Decay momentum
        const decay = physicsConfig.momentumDecay * (delta / 1000);
        this.momentum = Math.max(0, this.momentum - decay);

        // Decay dive bonus
        if (this.diveBonus > 1.0) {
            const diveDecay = physicsConfig.diveDecayRate * (delta / 1000);
            this.diveBonus = Math.max(1.0, this.diveBonus - diveDecay);
        }

        // Handle penalty timer
        if (this.speedPenaltyTimer > 0) {
            this.speedPenaltyTimer -= delta;
            if (this.speedPenaltyTimer <= 0) {
                this.speedPenaltyMultiplier = 1.0;
            }
        }

        // Calculate final speed
        const strokeMultiplier = physicsConfig.strokeMultipliers[this.strokeType] || 1.0;
        this.speed = this.momentum
            * this.frequencySpeedMultiplier
            * this.clickRateMultiplier
            * this.diveBonus
            * this.speedPenaltyMultiplier
            * strokeMultiplier;
    }

    updateAIPhysics(time, delta) {
        this.aiRhythmTimer += delta;

        if (this.aiRhythmTimer >= this.aiStrokeInterval * 1000) {
            // AI Stroke
            this.aiRhythmTimer = 0;
            this.aiStrokeInterval = ((Math.random() * 0.4) + 0.6) / this.aiSkill;
        }

        // AI Speed Calculation
        const strokeMultiplier = physicsConfig.strokeMultipliers[this.strokeType] || 1.0;
        // Base speed around 100, modified by skill
        // If skill is 1.2-1.6, speed is 120-160 * multiplier
        const baseSpeed = physicsConfig.aiSpeedBase || 100;
        this.speed = (baseSpeed * 0.05) * this.aiSkill * strokeMultiplier;
        // Note: Swimmer.js used `5 * skill`. 5 is 0.05 of 100.
    }

    processStroke(time, keyPressed) {
        const timeSinceLastStroke = time - this.lastStrokeTime;
        this.lastStrokeTime = time;
        this.strokeCount++;

        // Input tracking
        this.totalTapCount++;
        this.clickHistory.push(time);
        this.recentClickTimes.push(time);
        if (this.recentClickTimes.length > 5) this.recentClickTimes.shift();

        this.updateClickRateMultiplier(time);

        let wasCorrect = false;
        let momentumGain = 0;

        if (keyPressed === this.expectedNextKey) {
            wasCorrect = true;
            momentumGain = physicsConfig.momentumGainBase;

            // Timing bonus
            if (this.strokeCount > 1) {
                const min = physicsConfig.timingExcellentMin;
                const max = physicsConfig.timingExcellentMax;
                if (timeSinceLastStroke >= min && timeSinceLastStroke <= max) {
                    momentumGain += physicsConfig.momentumGainBonus;
                } else if (timeSinceLastStroke > 1000) {
                    momentumGain -= 1;
                }
            }

            this.momentum = Math.min(physicsConfig.maxMomentum, this.momentum + momentumGain);
            this.expectedNextKey = (keyPressed === 'left') ? 'right' : 'left';
        } else {
            wasCorrect = false;
            this.missTapCount++;
            this.momentum = Math.max(0, this.momentum - physicsConfig.momentumGainPenalty);

            this.speedPenaltyTimer = 2000;
            this.speedPenaltyMultiplier = 0.7;
        }

        return { wasCorrect, momentumGain };
    }

    dive(time, bonusMultiplier) {
        this.hasDived = true;
        this.lastStrokeTime = time;

        let startMomentum = physicsConfig.diveBaseMomentum;
        if (bonusMultiplier > 1.0) {
            startMomentum *= bonusMultiplier;
            this.diveBonus = bonusMultiplier;
        }

        this.momentum = Math.min(physicsConfig.maxMomentum, startMomentum);
    }

    updateClickFrequency(currentTime) {
        const window = 2000;
        this.clickHistory = this.clickHistory.filter(t => currentTime - t <= window);

        const count = this.clickHistory.length;
        const clicksPerSec = count / (window / 1000);

        const ratio = Math.min(clicksPerSec / 10, 1.0);
        this.frequencySpeedMultiplier = 1.0 + (Math.sqrt(ratio) * 0.1);
    }

    updateClickRateMultiplier(currentTime) {
        if (this.recentClickTimes.length < 2) {
            this.clickRateMultiplier = 1.0;
            return;
        }

        let totalTime = 0;
        for (let i = 1; i < this.recentClickTimes.length; i++) {
            totalTime += this.recentClickTimes[i] - this.recentClickTimes[i-1];
        }
        const avgTime = totalTime / (this.recentClickTimes.length - 1);
        const rate = 1000 / avgTime;

        const baseRate = 2.0;
        const ratio = rate / baseRate;

        if (ratio >= 1.0) {
            const bonus = Math.log(ratio) / Math.log(3);
            this.clickRateMultiplier = Math.min(1.0 + (bonus * 0.2), 1.2);
        } else {
            this.clickRateMultiplier = Math.max(0.5 + (ratio * 0.5), 0.5);
        }
    }
}
