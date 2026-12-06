export type WizardStep =
  | 'welcome'
  | 'license'
  | 'backup'
  | 'method'
  | 'cloudList'
  | 'cloudKey'
  | 'player2'
  | 'local'
  | 'character'
  | 'tour'
  | 'finish';
export type WizardRoad = 'cloud' | 'player2' | 'local' | null;
export interface WizardFooterAction {
  label: string;
  disabled?: boolean;
  run: () => void;
}
export const WIZARD_DOT_STEPS: WizardStep[] = [
  'welcome',
  'license',
  'backup',
  'method',
  'cloudKey',
  'character',
  'tour',
  'finish',
];
class WizardStore {
  step = $state<WizardStep>('welcome');
  road = $state<WizardRoad>(null);
  cloudProvider = $state<string>('');
  tourIndex = $state(0);
  dir = $state<1 | -1>(1);
  forceOpen = $state(false);
  footerPrimary = $state<WizardFooterAction | null>(null);
  reset() {
    this.step = 'welcome';
    this.road = null;
    this.cloudProvider = '';
    this.tourIndex = 0;
    this.dir = 1;
    this.footerPrimary = null;
  }
  reopen() {
    this.reset();
    this.forceOpen = true;
  }
  setFooterAction(action: WizardFooterAction | null) {
    this.footerPrimary = action;
  }
  dotStep(): WizardStep {
    switch (this.step) {
      case 'cloudList':
      case 'cloudKey':
      case 'player2':
      case 'local':
        return 'cloudKey';
      default:
        return this.step;
    }
  }
  dotIndex(): number {
    return Math.max(0, WIZARD_DOT_STEPS.indexOf(this.dotStep()));
  }
  chooseRoad(road: Exclude<WizardRoad, null>) {
    this.road = road;
    this.dir = 1;
    this.footerPrimary = null;
    this.step = road === 'cloud' ? 'cloudList' : road;
  }
  next() {
    this.dir = 1;
    this.footerPrimary = null;
    switch (this.step) {
      case 'welcome':
        this.step = 'license';
        break;
      case 'license':
        break;
      case 'method':
        break;
      case 'backup':
        this.step = 'method';
        break;
      case 'cloudList':
        if (this.cloudProvider) this.step = 'cloudKey';
        break;
      case 'cloudKey':
      case 'player2':
      case 'local':
        this.step = 'character';
        break;
      case 'character':
        this.tourIndex = 0;
        this.step = 'tour';
        break;
      case 'tour':
        this.step = 'finish';
        break;
      case 'finish':
        break;
    }
  }
  back() {
    this.dir = -1;
    this.footerPrimary = null;
    switch (this.step) {
      case 'welcome':
        break;
      case 'license':
        break;
      case 'method':
        this.step = 'backup';
        break;
      case 'backup':
        this.step = 'license';
        break;
      case 'cloudList':
        this.step = 'method';
        break;
      case 'cloudKey':
        this.step = 'cloudList';
        break;
      case 'player2':
      case 'local':
        this.step = 'method';
        break;
      case 'character':
        if (this.road === 'cloud') this.step = this.cloudProvider ? 'cloudKey' : 'cloudList';
        else if (this.road === 'player2') this.step = 'player2';
        else if (this.road === 'local') this.step = 'local';
        else this.step = 'method';
        break;
      case 'tour':
        if (this.tourIndex > 0) this.tourIndex -= 1;
        else this.step = 'character';
        break;
      case 'finish':
        this.step = 'tour';
        break;
    }
  }
  acceptLicense() {
    this.dir = 1;
    this.footerPrimary = null;
    this.step = 'backup';
  }
}
export const wizardStore = new WizardStore();
