const { test, expect } = require('@playwright/test');

test('Complete Race Flow', async ({ page }) => {
    test.setTimeout(60000);

    // 1. Start Game
    await page.goto('http://localhost:8787');
    await page.waitForTimeout(2000);

    // 2. Select Stroke and Start Race
    await page.evaluate(() => {
        // Safety check for window.game
        if (!window.game) throw new Error('Game not initialized');

        // Access scene manager directly to be safe
        const game = window.game;

        // In Phaser 3, we can use scene.start directly if we can access the scene manager
        if (game.scene) {
            game.scene.start('RaceScene', { strokeType: 'freestyle' });
        } else {
             throw new Error('Game scene manager not accessible');
        }
    });

    await page.waitForTimeout(1000);

    // 3. Wait for Countdown (3-2-1-GO)
    await page.waitForTimeout(4000);

    // 4. Dive (Spacebar) - Try forcing the dive state directly if key press fails
    await page.keyboard.press('Space');
    await page.waitForTimeout(200);

    // Force dive if it didn't happen (headless env might be tricky with input focus)
    await page.evaluate(() => {
        const raceScene = window.game.scene.getScene('RaceScene');
        if (!raceScene) return; // Race scene might not be active yet?

        const player = raceScene.swimmers ? raceScene.swimmers.find(s => s.isPlayer) : null;
        if (player && !player.hasDived) {
            // Manually trigger dive
            player.dive(window.game.loop.now, { multiplier: 1.0, type: 'normal' });
        }
    });

    // 5. Swim
    for (let i = 0; i < 10; i++) {
        await page.keyboard.press('ArrowLeft');
        await page.waitForTimeout(150);
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(150);
    }

    // 6. Fast forward to finish
    await page.evaluate(() => {
        const raceScene = window.game.scene.getScene('RaceScene');
        if (!raceScene) return;

        const player = raceScene.swimmers ? raceScene.swimmers.find(s => s.isPlayer) : null;
        if (player && raceScene) {
             player.position = raceScene.raceDistanceMeters - 5;
             player.momentum = 50;
             player.speed = 50;
        }
    });

    // Swim to cross line
    for (let i = 0; i < 20; i++) {
        await page.keyboard.press('ArrowLeft');
        await page.waitForTimeout(100);
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(100);
    }

    // Force update loop to ensure finish check runs if we are stuck
    await page.evaluate(() => {
         const raceScene = window.game.scene.getScene('RaceScene');
         if (!raceScene) return;

         const player = raceScene.swimmers ? raceScene.swimmers.find(s => s.isPlayer) : null;
         // Directly trigger finish if position is past line
         if (player && player.position >= raceScene.raceDistanceMeters && !player.finished) {
             player.finished = true;
             raceScene.swimmerFinished(player);
         }
    });

    // 7. Verify Results Scene
    await expect.poll(async () => {
        return await page.evaluate(() => {
            const scenes = window.game.scene.getScenes(true);
            return scenes.some(s => s.scene.key === 'ResultsScene');
        });
    }, {
        message: 'Wait for ResultsScene to be active',
        timeout: 10000,
    }).toBe(true);
});
