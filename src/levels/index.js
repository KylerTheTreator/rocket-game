// Every level, in the order the menu shows them. To add one, write it (see README.md in this
// folder) and list it here.
import { apollo, returnFromMoon, sandbox } from './apollo/apollo.js';
import { mars, marsLanding, marsReturn, solarSandbox } from './mars/mars.js';

export const LEVELS = [apollo, returnFromMoon, mars, marsLanding, marsReturn, sandbox, solarSandbox];
