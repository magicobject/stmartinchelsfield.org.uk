// The @live-calendar checks only: does the parish's calendar still agree with what our pages say?
import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({ ...base, grep: /@live-calendar/, grepInvert: undefined });
