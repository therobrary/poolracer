import { physicsConfig } from '../config/physicsConfig.js';
import { SwimmerLogic } from './SwimmerLogic.js';

export default class Swimmer {
    constructor(scene, x, y, lane, isPlayer = false, strokeType = 'freestyle', isPortraitMode = false) {
        this.scene = scene;

        // Initialize Logic
        const minSkill = physicsConfig.aiSkillMin;
        const maxSkill = physicsConfig.aiSkillMax;
        const skill = isPlayer ? 1.0 : Phaser.Math.FloatBetween(minSkill, maxSkill);

        this.logic = new SwimmerLogic(lane, isPlayer, strokeType, skill);

        // Visual State
        this.x = x;
        this.y = y;
        this.startX = x;
        this.startY = y;
        this.isPortraitMode = true;
        
        // Map logic properties to this for compatibility with Scene
        // (Scene accesses swimmer.lane, swimmer.isPlayer, etc.)
        this.lane = lane;
        this.isPlayer = isPlayer;
        this.strokeType = strokeType;
        
        this.createVisuals();
    }
    
    // Proxy properties to logic
    get speed() { return this.logic.speed; }
    set speed(v) { this.logic.speed = v; } // Setter needed if scene modifies it directly (e.g. tests)

    get momentum() { return this.logic.momentum; }
    set momentum(v) { this.logic.momentum = v; }

    get position() { return this.logic.position; }
    set position(v) { this.logic.position = v; }

    get finished() { return this.logic.finished; }
    set finished(v) { this.logic.finished = v; }

    get finishTime() { return this.logic.finishTime; }
    set finishTime(v) { this.logic.finishTime = v; }

    get hasDived() { return this.logic.hasDived; }
    set hasDived(v) { this.logic.hasDived = v; }

    get expectedNextKey() { return this.logic.expectedNextKey; }

    get missTapCount() { return this.logic.missTapCount; }
    get totalTapCount() { return this.logic.totalTapCount; }

    get frequencySpeedMultiplier() { return this.logic.frequencySpeedMultiplier; }
    get clickRateMultiplier() { return this.logic.clickRateMultiplier; }
    get diveBonus() { return this.logic.diveBonus; }
    get speedPenaltyMultiplier() { return this.logic.speedPenaltyMultiplier; }
    get speedPenaltyTimer() { return this.logic.speedPenaltyTimer; }
    
    createVisuals() {
        // Determine team colors based on lane
        // RH Seahawks: lanes 1,3,5 (indices 0,2,4) - blue swimsuits
        // Ravensworth Ravens: lanes 2,4,6 (indices 1,3,5) - navy swimsuits
        const isSeahawks = this.lane % 2 === 0; // Even lane indices (0,2,4) are Seahawks
        
        // Color scheme
        let skinColor, swimsuitColor, teamName, capColor;
        if (this.isPlayer) {
            skinColor = 0xffdbac; // Skin tone
            swimsuitColor = 0x008b8b; // Teal swimsuit for RH Seahawks
            teamName = 'RH Seahawks';
            capColor = 0xc0c0c0; // Silver cap
        } else if (isSeahawks) {
            skinColor = 0xffdbac; // Skin tone
            swimsuitColor = 0x008b8b; // Teal swimsuit for RH Seahawks
            teamName = 'RH Seahawks';
            capColor = 0xc0c0c0; // Silver cap
        } else {
            skinColor = 0xffdbac; // Skin tone
            swimsuitColor = 0x1a1a4d; // Navy blue swimsuit
            teamName = 'Ravensworth Ravens';
            capColor = 0x000080; // Navy blue cap
        }
        
        // Swimmer oriented upwards (head at top, feet at bottom)
        const headY = this.y - 12;
        const bodyY = this.y;
        const armY = this.y;
        const legY = this.y + 8;
        const feetY = legY + 8;

        // Create swimmer body (torso in swimsuit) - vertical orientation
        this.body = this.scene.add.rectangle(this.x, bodyY, 10, 20, swimsuitColor);
        
        // Create swimmer head (skin tone) - above body
        this.head = this.scene.add.circle(this.x, headY, 5, skinColor);
        this.head.setStrokeStyle(1, 0xd4a574, 1);
        
        // Create swim cap
        this.cap = this.scene.add.arc(this.x, headY - 2, 5, Phaser.Math.DegToRad(180), Phaser.Math.DegToRad(0), false, capColor);
        this.cap.setStrokeStyle(0.5, 0x000000, 0.3);
        
        // Create arms
        this.leftArm = this.scene.add.rectangle(this.x - 7, armY, 3, 8, skinColor);
        this.rightArm = this.scene.add.rectangle(this.x + 7, armY, 3, 8, skinColor);
        
        // Create legs
        this.leftLeg = this.scene.add.rectangle(this.x - 4, legY, 3, 12, skinColor);
        this.rightLeg = this.scene.add.rectangle(this.x + 4, legY, 3, 12, skinColor);
        
        // Create feet
        this.leftFoot = this.scene.add.circle(this.x - 4, feetY, 2, skinColor);
        this.rightFoot = this.scene.add.circle(this.x + 4, feetY, 2, skinColor);
        
        if (this.strokeType === 'backstroke') {
            this.head.setFillStyle(0xffeedd);
        }
        
        // Group all parts including the cap
        this.sprite = this.scene.add.group([
            this.body, this.head, this.cap, this.leftArm, this.rightArm, 
            this.leftLeg, this.rightLeg, this.leftFoot, this.rightFoot
        ]);
        
        // Store team info for debugging
        this.teamName = teamName;
        this.swimsuitColor = swimsuitColor;
        
        // Animation state
        this.animFrame = 0;
        this.animTimer = 0;
        this.strokeAnimationActive = false;
        this.waterTrail = [];
        this.maxTrailParticles = 8;
    }
    
    update(time, delta) {
        if (this.finished) return;
        
        // Update Logic
        this.logic.update(time, delta);
        
        // Update visual position based on logical position
        const startLineYOffset = 100;
        const actualStartLineY = this.scene.poolWorldLength - startLineYOffset;

        const newY = actualStartLineY - (this.position * this.scene.pixelsPerMeter);
        this.updatePosition(this.x, newY);

        if (this.position >= this.scene.raceDistanceMeters && !this.finished) {
            this.finished = true;
            this.finishTime = time;
            this.scene.swimmerFinished(this);
        }
        
        // Animate swimming
        this.updateAnimation(time, delta);
    }
    
    updateAnimation(time, delta) {
        this.animTimer += delta;
        
        // Enhanced swimming animation based on speed and stroke type
        // Speed is now managed by logic
        const animSpeed = Math.max(100, 300 - (this.speed * 20));
        
        if (this.animTimer >= animSpeed) {
            this.animFrame = (this.animFrame + 1) % 8; // More animation frames
            this.animTimer = 0;
            
            // Enhanced stroke-specific animations
            this.updateStrokeAnimation();
            
            // Create water trail particles when moving
            if (this.speed > 2) {
                this.createWaterTrail();
            }
        }
        
        // Update water trail particles
        this.updateWaterTrail(delta);
        
        // Body bobbing animation when swimming
        if (this.hasDived && this.speed > 0) {
            const bobOffset = Math.sin(time * 0.008) * 2;
            this.body.y = this.y + bobOffset;
            this.head.y = this.y + bobOffset;
            this.cap.y = this.y + bobOffset; // Cap moves with head
        }
    }
    
    updateStrokeAnimation() {
        const intensity = Math.min(this.speed / 5, 2.0);

        // Base Y positions for parts relative to this.y (center of swimmer)
        const armBaseY = this.y; // Arms aligned with body center
        const legBaseY = this.y + 8; // Legs start below body center
        const feetBaseY = legBaseY + 8; // Feet start below legs
        const headBaseY = this.y - 12; // Head is above body center

        switch (this.strokeType) {
            case 'freestyle':
                const freestylePhase = Math.sin(this.animFrame * Math.PI / 4);
                const armSideReach = freestylePhase * (5 + intensity * 1.5); // Sideways reach

                // Sideways arm movement (Screen X-axis)
                this.leftArm.x = this.x - 7 + armSideReach;
                this.rightArm.x = this.x + 7 - armSideReach;

                // Forward/backward arm reach (Screen Y-axis, negative is "up" or "forward")
                // this.y is swimmer's center. Arms are initially at armBaseY (this.y).
                // Reaching forward means decreasing Y.
                this.leftArm.y = armBaseY - (Math.max(0, freestylePhase) * 5);
                this.rightArm.y = armBaseY - (Math.max(0, -freestylePhase) * 5);

                this.leftArm.rotation = freestylePhase * 0.5;
                this.rightArm.rotation = -freestylePhase * 0.5;

                const legKickSide = Math.sin(this.animFrame * Math.PI / 2) * (3 + intensity * 1.2); // Sideways kick
                // Sideways leg kick (Screen X-axis)
                this.leftLeg.x = this.x - 4 + legKickSide;
                this.rightLeg.x = this.x + 4 - legKickSide;

                // Legs are positioned at legBaseY. Flutter kick is primarily sideways.
                // If there's a forward/backward component to the kick, it would modify Y.
                this.leftLeg.y = legBaseY;
                this.rightLeg.y = legBaseY;

                // Feet X (sideways motion, similar to legs)
                this.leftFoot.x = (this.x - 4) + legKickSide * 0.8;
                this.rightFoot.x = (this.x + 4) - legKickSide * 0.8;
                
                // Feet Y (base position)
                this.leftFoot.y = feetBaseY;
                this.rightFoot.y = feetBaseY;

                this.body.rotation = freestylePhase * 0.08; // Body roll (Z-axis rotation)
                break;

            case 'backstroke':
                const backstrokePhase = Math.cos(this.animFrame * Math.PI / 4);
                const backstrokeSideOffset = backstrokePhase * (7 + intensity * 1.2); // Sideways offset

                // Sideways arm movement (Screen X-axis)
                this.leftArm.x = this.x - 7 + backstrokeSideOffset;
                this.rightArm.x = this.x + 7 - backstrokeSideOffset;

                // Forward/backward arm reach ("over the head" - Screen Y-axis, negative is "up")
                // Arms reach "upwards" (decreasing Y) and then pull "downwards" (increasing Y) relative to armBaseY
                this.leftArm.y = armBaseY - (backstrokePhase > 0 ? Math.abs(backstrokePhase) * 5 : -Math.abs(backstrokePhase) * 3); // Reach up, pull down
                this.rightArm.y = armBaseY - (backstrokePhase < 0 ? Math.abs(backstrokePhase) * 5 : -Math.abs(backstrokePhase) * 3); // Reach up, pull down

                this.leftArm.rotation = backstrokePhase * 0.7;
                this.rightArm.rotation = -backstrokePhase * 0.7;

                const backKickSide = Math.sin(this.animFrame * Math.PI / 2) * (3 + intensity * 1.1); // Sideways kick
                // Sideways leg kick (Screen X-axis)
                this.leftLeg.x = this.x - 4 + backKickSide;
                this.rightLeg.x = this.x + 4 - backKickSide;
                
                // Legs base Y position
                this.leftLeg.y = legBaseY;
                this.rightLeg.y = legBaseY;

                // Feet X (sideways motion)
                this.leftFoot.x = (this.x - 4) + backKickSide * 0.8;
                this.rightFoot.x = (this.x + 4) - backKickSide * 0.8;
                
                // Feet Y (base position)
                this.leftFoot.y = feetBaseY;
                this.rightFoot.y = feetBaseY;

                this.head.setFillStyle(0xffeedd); // Keep face up color
                break;

            case 'breaststroke':
                const breastPhase = Math.sin(this.animFrame * Math.PI / 3) * (1 + intensity * 0.5);
                const armSweepSide = Math.abs(breastPhase) * 10; // Sideways sweep

                // Sideways arm movement (Screen X-axis)
                this.leftArm.x = this.x - 7 - armSweepSide;
                this.rightArm.x = this.x + 7 + armSweepSide;

                // Forward/backward arm pull (Screen Y-axis, negative is "forward/up")
                const armForwardExtensionY = Math.cos(this.animFrame * Math.PI / 3) * 5;
                this.leftArm.y = armBaseY - armForwardExtensionY; // Moves "up"
                this.rightArm.y = armBaseY - armForwardExtensionY; // Moves "up"

                // Arm "length" (height of rectangle) changes during sweep
                this.leftArm.height = 8 + armSweepSide * 0.6;
                this.rightArm.height = 8 + armSweepSide * 0.6;
                this.leftArm.rotation = breastPhase * 0.3;
                this.rightArm.rotation = -breastPhase * 0.3;

                const breastKickPhase = Math.sin(this.animFrame * Math.PI / 3);
                const legSeparationSide = Math.abs(breastKickPhase) * 4; // Sideways separation
                // Sideways leg separation (Screen X-axis)
                this.leftLeg.x = this.x - 4 - legSeparationSide;
                this.rightLeg.x = this.x + 4 + legSeparationSide;

                // Backward leg propulsion (Screen Y-axis, positive is "backward/down")
                // Legs start at legBaseY (this.y + 8). Propulsion moves them further "down" (increasing Y).
                const legPropulsionY = Math.max(0, breastKickPhase) * 4;
                this.leftLeg.y = legBaseY + legPropulsionY;
                this.rightLeg.y = legBaseY + legPropulsionY;

                // Feet follow legs
                this.leftFoot.x = this.x - 4 - legSeparationSide * 1.3;
                this.rightFoot.x = this.x + 4 + legSeparationSide * 1.3;
                this.leftFoot.y = legBaseY + Math.max(0, breastKickPhase) * 3 + 8; // Relative to legBaseY, then add offset to feet
                this.rightFoot.y = legBaseY + Math.max(0, breastKickPhase) * 3 + 8;


                // Body undulation (along length of swimmer - Y-axis)
                this.body.scaleY = 1.0 + Math.sin(this.animFrame * Math.PI / 3) * 0.2;
                this.body.scaleX = 1.0; // Reset scaleX
                break;

            case 'butterfly':
                const butterflyPhase = Math.sin(this.animFrame * Math.PI / 2.5) * (1 + intensity * 0.3);
                const wingSpanSide = Math.abs(butterflyPhase) * 7; // Sideways wingspan element

                // Sideways arm movement (Screen X-axis, together)
                this.leftArm.x = this.x - 7 + butterflyPhase * 5;
                this.rightArm.x = this.x + 7 + butterflyPhase * 5; // Note: original had same direction, might need one to be - for outward flap

                // Forward/backward arm sweep (Screen Y-axis, together, negative is "forward/up")
                const armSweepY = Math.cos(this.animFrame * Math.PI / 2.5) * 6;
                this.leftArm.y = armBaseY - armSweepY;
                this.rightArm.y = armBaseY - armSweepY;

                this.leftArm.rotation = butterflyPhase * 0.8;
                this.rightArm.rotation = butterflyPhase * 0.8; // Arms rotate together
                // Arm "length" (height of rectangle) changes
                this.leftArm.height = 8 + wingSpanSide * 0.4;
                this.rightArm.height = 8 + wingSpanSide * 0.4;

                const dolphinKickSide = Math.sin(this.animFrame * Math.PI / 2.5) * (4 + intensity * 1.2); // Sideways kick
                // Sideways leg kick (Screen X-axis, together)
                this.leftLeg.x = this.x - 4 + dolphinKickSide;
                this.rightLeg.x = this.x + 4 + dolphinKickSide; // Should be same direction for dolphin kick X component

                // Forward/backward leg undulation (Screen Y-axis, negative is "forward/up" part of wave)
                // Legs start at legBaseY. Undulation moves Y.
                const legUndulationY = Math.sin(this.animFrame * Math.PI / 2.5) * 3;
                this.leftLeg.y = legBaseY - legUndulationY;
                this.rightLeg.y = legBaseY - legUndulationY;

                // Feet follow legs
                this.leftFoot.x = this.x - 4 + dolphinKickSide * 1.3;
                this.rightFoot.x = this.x + 4 + dolphinKickSide * 1.3; // Same X direction
                const footUndulationY = Math.sin(this.animFrame * Math.PI / 2.5) * 4;
                // Feet start at feetBaseY. Undulation moves Y.
                this.leftFoot.y = feetBaseY - footUndulationY;
                this.rightFoot.y = feetBaseY - footUndulationY;

                // Body undulation (along length - Y-axis)
                this.body.scaleY = 1.0 + Math.sin(this.animFrame * Math.PI / 2.5) * 0.3;
                this.body.scaleX = 1.0; // Reset
                this.body.rotation = Math.sin(this.animFrame * Math.PI / 2.5) * 0.15; // Roll

                // Head/Cap movement (Screen Y-axis bobbing, negative is "up")
                const headBobY = Math.sin(this.animFrame * Math.PI / 2.5) * 4;
                this.head.y = headBaseY - headBobY;
                this.cap.y = headBaseY - headBobY - 2; // Cap is slightly above head center
                // Head X is fixed relative to swimmer's X (center of lane)
                this.head.x = this.x;
                this.cap.x = this.x; // Cap X aligned with head X

                break;
        }
    }
    
    createWaterTrail() {
        // Create water droplet behind swimmer
        const trail = this.scene.add.circle(
            this.x - 15 + Phaser.Math.Between(-3, 3),
            this.y + Phaser.Math.Between(-8, 8),
            Phaser.Math.Between(1, 3),
            0x87ceeb,
            0.7
        );
        
        this.waterTrail.push({
            particle: trail,
            life: 1000, // 1 second lifetime
            initialAlpha: 0.7
        });
        
        // Remove old particles
        if (this.waterTrail.length > this.maxTrailParticles) {
            const oldest = this.waterTrail.shift();
            oldest.particle.destroy();
        }
    }
    
    updateWaterTrail(delta) {
        this.waterTrail.forEach((trail, index) => {
            trail.life -= delta;
            
            if (trail.life <= 0) {
                trail.particle.destroy();
                this.waterTrail.splice(index, 1);
            } else {
                // Fade out and drift
                const alpha = (trail.life / 1000) * trail.initialAlpha;
                trail.particle.setAlpha(alpha);
                trail.particle.x -= delta * 0.02; // Drift backward
                trail.particle.y += Math.sin(trail.life * 0.01) * 0.1; // Gentle wave motion
            }
        });
    }
    
    updatePosition(x, y) {
        const deltaX = x - this.x;
        const deltaY = y - this.y;
        
        this.x = x;
        this.y = y;
        
        // Move all visual components
        this.body.x += deltaX;
        this.body.y += deltaY;
        this.head.x += deltaX;
        this.head.y += deltaY;
        this.cap.x += deltaX;
        this.cap.y += deltaY;
        this.leftArm.x += deltaX;
        this.leftArm.y += deltaY;
        this.rightArm.x += deltaX;
        this.rightArm.y += deltaY;
        this.leftLeg.x += deltaX;
        this.leftLeg.y += deltaY;
        this.rightLeg.x += deltaX;
        this.rightLeg.y += deltaY;
        this.leftFoot.x += deltaX;
        this.leftFoot.y += deltaY;
        this.rightFoot.x += deltaX;
        this.rightFoot.y += deltaY;
    }
    
    stroke(time, keyPressed = null) {
        // Delegate to logic
        if (!this.isPlayer) return 1.0;
        if (!this.hasDived) return 0;
        
        const result = this.logic.processStroke(time, keyPressed);
        
        // Visual feedback based on result
        this.createStrokeEffect(result.wasCorrect, result.momentumGain);
        
        // Enhanced body animation based on stroke quality
        const scaleIntensity = result.wasCorrect ? 1.0 + (result.momentumGain / 100) : 0.8;
        this.scene.tweens.add({
            targets: this.body,
            scaleX: 1.0 + (scaleIntensity * 0.3),
            scaleY: 1.0 - (scaleIntensity * 0.2),
            duration: result.wasCorrect ? 150 : 80,
            yoyo: true,
            ease: 'Power2'
        });
        
        // Arm stroke animation
        const armToAnimate = keyPressed === 'left' ? this.leftArm : this.rightArm;
        this.scene.tweens.add({
            targets: armToAnimate,
            scaleX: result.wasCorrect ? 1.4 : 0.8,
            duration: 120,
            yoyo: true,
            ease: 'Back.easeOut'
        });
        
        // Text feedback
        if (!result.wasCorrect) {
            const missIndicator = this.scene.add.text(this.x, this.y - 25, '✗ MISS!', {
                font: 'bold 14px Arial',
                fill: '#ff0000',
                stroke: '#000000',
                strokeThickness: 2
            }).setOrigin(0.5);
            
            this.scene.tweens.add({
                targets: missIndicator,
                alpha: 0,
                y: this.y - 45,
                duration: 1000,
                onComplete: () => {
                    missIndicator.destroy();
                }
            });
            
            this.scene.cameras.main.shake(100, 0.005);
            
            const penaltyIndicator = this.scene.add.text(this.x, this.y - 50, 'SPEED PENALTY!', {
                font: 'bold 12px Arial',
                fill: '#ff6600',
                stroke: '#000000',
                strokeThickness: 2
            }).setOrigin(0.5);
            
            this.scene.tweens.add({
                targets: penaltyIndicator,
                alpha: 0,
                y: this.y - 70,
                duration: 2000,
                onComplete: () => {
                    penaltyIndicator.destroy();
                }
            });
        } else if (result.momentumGain > 50) {
            const goodIndicator = this.scene.add.text(this.x, this.y - 25, 'GOOD!', {
                font: 'bold 12px Arial',
                fill: '#00ff00',
                stroke: '#000000',
                strokeThickness: 1
            }).setOrigin(0.5);
            
            this.scene.tweens.add({
                targets: goodIndicator,
                alpha: 0,
                y: this.y - 35,
                scaleX: 1.2,
                scaleY: 1.2,
                duration: 800,
                onComplete: () => {
                    goodIndicator.destroy();
                }
            });
        }

        return result.wasCorrect ? 1.0 : 0;
    }
    
    createStrokeEffect(wasCorrectKey, momentumGain) {
        if (!wasCorrectKey) return;
        
        // Create splash particles for good strokes
        const particleCount = Math.min(8, Math.floor(momentumGain / 10));
        
        for (let i = 0; i < particleCount; i++) {
            const splash = this.scene.add.circle(
                this.x + Phaser.Math.Between(-12, 8),
                this.y + Phaser.Math.Between(-8, 8),
                Phaser.Math.Between(1, 3),
                0x87ceeb,
                0.8
            );
            
            this.scene.tweens.add({
                targets: splash,
                x: splash.x + Phaser.Math.Between(-15, 15),
                y: splash.y + Phaser.Math.Between(-10, 10),
                alpha: 0,
                scaleX: 0.2,
                scaleY: 0.2,
                duration: Phaser.Math.Between(300, 600),
                ease: 'Power2.easeOut',
                onComplete: () => splash.destroy()
            });
        }
        
        // Create momentum boost effect for excellent strokes
        if (momentumGain > 50) {
            const boostRing = this.scene.add.circle(this.x, this.y, 5, 0x00ff00, 0);
            boostRing.setStrokeStyle(2, 0x00ff00, 0.8);
            
            this.scene.tweens.add({
                targets: boostRing,
                radius: 25,
                alpha: 0,
                duration: 400,
                ease: 'Power2.easeOut',
                onComplete: () => boostRing.destroy()
            });
        }
    }
    
    dive(time, diveTimingBonus = null) {
        let bonus = 1.0;
        if (diveTimingBonus) {
            bonus = diveTimingBonus.multiplier;
        }
        
        this.logic.dive(time, bonus);

        // Visual effects
        const effectIntensity = bonus;
        
        this.scene.tweens.add({
            targets: [this.body, this.head, this.leftArm, this.rightArm],
            scaleX: 1.2 + (effectIntensity * 0.3),
            duration: 200 + (effectIntensity * 100),
            yoyo: true,
            ease: 'Power2'
        });
        
        this.createDiveSplash(diveTimingBonus);
    }
    
    createDiveSplash(diveTimingBonus) {
        const splashIntensity = diveTimingBonus ? diveTimingBonus.multiplier : 1.0;
        const particleCount = Math.floor(5 + (splashIntensity * 8));
        
        // Main splash particles
        for (let i = 0; i < particleCount; i++) {
            const splash = this.scene.add.circle(
                this.x + Phaser.Math.Between(-15, 15),
                this.y + Phaser.Math.Between(-8, 8),
                Phaser.Math.Between(2, 5),
                0x87ceeb,
                0.9
            );
            
            this.scene.tweens.add({
                targets: splash,
                x: splash.x + Phaser.Math.Between(-30, 30),
                y: splash.y + Phaser.Math.Between(-20, 20),
                alpha: 0,
                scaleX: 0.1,
                scaleY: 0.1,
                duration: Phaser.Math.Between(400, 800),
                ease: 'Power2.easeOut',
                onComplete: () => splash.destroy()
            });
        }
        
        // Water ripples for good dives
        if (splashIntensity > 1.2) {
            for (let i = 0; i < 3; i++) {
                const ripple = this.scene.add.circle(this.x, this.y, 8, 0x87ceeb, 0);
                ripple.setStrokeStyle(2, 0x87ceeb, 0.6);
                
                this.scene.tweens.add({
                    targets: ripple,
                    radius: 40 + (i * 15),
                    alpha: 0,
                    duration: 600 + (i * 200),
                    delay: i * 100,
                    ease: 'Power2.easeOut',
                    onComplete: () => ripple.destroy()
                });
            }
        }
        
        // Perfect dive burst effect
        if (diveTimingBonus && diveTimingBonus.type === 'perfect') {
            const burst = this.scene.add.circle(this.x, this.y, 3, 0xffffff, 0.8);
            
            this.scene.tweens.add({
                targets: burst,
                radius: 50,
                alpha: 0,
                duration: 300,
                ease: 'Power3.easeOut',
                onComplete: () => burst.destroy()
            });
        }
    }
    
    destroy() {
        // Clean up water trail particles
        this.waterTrail.forEach(trail => {
            if (trail.particle) {
                trail.particle.destroy();
            }
        });
        this.waterTrail = [];
        
        // Destroy individual components
        if (this.body) this.body.destroy();
        if (this.head) this.head.destroy();
        if (this.cap) this.cap.destroy();
        if (this.leftArm) this.leftArm.destroy();
        if (this.rightArm) this.rightArm.destroy();
        if (this.leftLeg) this.leftLeg.destroy();
        if (this.rightLeg) this.rightLeg.destroy();
        if (this.leftFoot) this.leftFoot.destroy();
        if (this.rightFoot) this.rightFoot.destroy();
        
        // Destroy main sprite group
        if (this.sprite) this.sprite.destroy();
    }
}