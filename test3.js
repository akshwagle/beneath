const { execSync } = require('child_process');
execSync('npm i puppeteer', { stdio: 'inherit' });
const puppeteer = require('puppeteer');
(async () => {
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', err => console.log('PAGE ERROR:', err.toString()));
    await page.goto('http://localhost:3000');
    await new Promise(r => setTimeout(r, 2000));
    await page.screenshot({ path: 'test_after_fix.png' });
    console.log("Screenshot saved.");
    await browser.close();
})();
