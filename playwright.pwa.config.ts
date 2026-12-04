import{defineConfig}from'@playwright/test';
export default defineConfig({testDir:'./tests/pwa',workers:1,timeout:30000,use:{baseURL:'http://127.0.0.1:5173',locale:'it-IT',serviceWorkers:'allow'},webServer:{command:'node scripts/dev.mjs --preview-test',url:'http://127.0.0.1:5173',reuseExistingServer:false,timeout:60000},reporter:'list'});
