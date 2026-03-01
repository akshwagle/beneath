const puppeteer = require('puppeteer');
(async () => {
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', err => console.log('PAGE ERROR:', err.toString()));
    await page.goto('http://localhost:3000');
    // evaluate and see if the canvas is drawing anything
    const info = await page.evaluate(() => {
        return {
            canvasW: document.getElementById('gameCanvas').width,
            canvasH: document.getElementById('gameCanvas').height,
            bodyHtml: document.body.innerHTML
        };
    });
    console.log(info);
    await browser.close();
})();
