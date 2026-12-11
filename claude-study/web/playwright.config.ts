import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests/e2e',timeout:45000,fullyParallel:false,workers:1,reporter:'list',use:{baseURL:'http://127.0.0.1:4173',headless:true,channel:'chrome',viewport:{width:1440,height:1100},screenshot:'only-on-failure'},outputDir:'test-results'});
