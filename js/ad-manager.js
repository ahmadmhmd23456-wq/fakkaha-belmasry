export const AD_CONFIG = {
  // TODO: بعد الحصول على حساب وموافقة من مزود الإعلانات، غيّر provider إلى 'h5games'
  provider: null,
  publisherId: '',
  bannerSlotId: '',
  interstitialSlotId: '',
  rewardedSlotId: '',
  interstitialEveryNRounds: 3,
};

export class AdManager {
  constructor(config = AD_CONFIG) {
    this.config = { ...AD_CONFIG, ...config };
    this.adsEnabledByUser = true;
    this.roundsSinceInterstitial = 0;
    this.activeProviderAdapter = null;
  }

  isConfigured() {
    return Boolean(this.config.provider && this.config.publisherId && this.adsEnabledByUser);
  }

  setAdsEnabled(enabled) {
    this.adsEnabledByUser = Boolean(enabled);
  }

  setRoundsSinceInterstitial(count) {
    this.roundsSinceInterstitial = Math.max(0, Number(count) || 0);
  }

  async init() {
    if (!this.isConfigured()) return { ready: false, reason: 'not_configured' };
    return { ready: Boolean(this.activeProviderAdapter), reason: 'adapter_missing' };
  }

  mountBanner(containerEl) {
    if (!containerEl) return;
    if (!this.isConfigured() || !this.config.bannerSlotId) {
      containerEl.hidden = true;
      containerEl.innerHTML = '';
      return;
    }
    containerEl.hidden = true;
  }

  async maybeShowInterstitialAfterRound() {
    this.roundsSinceInterstitial += 1;
    if (!this.isConfigured() || !this.config.interstitialSlotId) return { shown: false, reason: 'not_configured' };
    if (this.roundsSinceInterstitial < this.config.interstitialEveryNRounds) return { shown: false, reason: 'frequency_cap' };
    if (!this.activeProviderAdapter || typeof this.activeProviderAdapter.showInterstitial !== 'function') {
      return { shown: false, reason: 'no_provider_adapter' };
    }
    try {
      const result = await this.activeProviderAdapter.showInterstitial(this.config.interstitialSlotId);
      if (result && result.shown) {
        this.roundsSinceInterstitial = 0;
        return { shown: true, reason: 'shown' };
      }
      return { shown: false, reason: 'provider_declined' };
    } catch {
      return { shown: false, reason: 'provider_error' };
    }
  }

  async requestRewardedHint() {
    if (!this.isConfigured() || !this.config.rewardedSlotId) return { rewarded: false, reason: 'not_configured' };
    if (!this.activeProviderAdapter || typeof this.activeProviderAdapter.showRewarded !== 'function') {
      return { rewarded: false, reason: 'no_provider_adapter' };
    }
    try {
      const result = await this.activeProviderAdapter.showRewarded(this.config.rewardedSlotId);
      if (result && result.completed === true) return { rewarded: true, reason: 'completed' };
      return { rewarded: false, reason: 'not_completed' };
    } catch {
      return { rewarded: false, reason: 'provider_error' };
    }
  }
}
