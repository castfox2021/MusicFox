import 'dart:io' show Platform;
import 'package:flutter/foundation.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';

class AdMobService {
  static const String androidAppId = 'ca-app-pub-2556523632103291~5091242125';
  static const String iosAppId = 'ca-app-pub-2556523632103291~9929790780';

  // Replace or pass via --dart-define for production Ad Unit IDs
  static String get bannerAdUnitId {
    if (kIsWeb) return '';
    const envAndroid = String.fromEnvironment('ADMOB_ANDROID_BANNER_ID');
    const envIos = String.fromEnvironment('ADMOB_IOS_BANNER_ID');
    if (Platform.isAndroid) {
      return envAndroid.isNotEmpty
          ? envAndroid
          : 'ca-app-pub-3940256099942544/6300978111';
    }
    if (Platform.isIOS) {
      return envIos.isNotEmpty
          ? envIos
          : 'ca-app-pub-3940256099942544/2934735716';
    }
    return '';
  }

  static String get interstitialAdUnitId {
    if (kIsWeb) return '';
    const envAndroid = String.fromEnvironment('ADMOB_ANDROID_INTERSTITIAL_ID');
    const envIos = String.fromEnvironment('ADMOB_IOS_INTERSTITIAL_ID');
    if (Platform.isAndroid) {
      return envAndroid.isNotEmpty
          ? envAndroid
          : 'ca-app-pub-2556523632103291/1060888381';
    }
    if (Platform.isIOS) {
      return envIos.isNotEmpty
          ? envIos
          : 'ca-app-pub-2556523632103291/3556683074';
    }
    return '';
  }

  static String get rewardedAdUnitId {
    if (kIsWeb) return '';
    const envAndroid = String.fromEnvironment('ADMOB_ANDROID_REWARDED_ID');
    const envIos = String.fromEnvironment('ADMOB_IOS_REWARDED_ID');
    if (Platform.isAndroid) {
      return envAndroid.isNotEmpty
          ? envAndroid
          : 'ca-app-pub-3940256099942544/5224354917';
    }
    if (Platform.isIOS) {
      return envIos.isNotEmpty
          ? envIos
          : 'ca-app-pub-3940256099942544/1712485313';
    }
    return '';
  }

  static Future<void> initialize() async {
    if (kIsWeb) return;
    await MobileAds.instance.initialize();
  }

  static BannerAd? createBannerAd({
    required void Function(Ad) onAdLoaded,
    required void Function(Ad, LoadAdError) onAdFailedToLoad,
  }) {
    final unitId = bannerAdUnitId;
    if (unitId.isEmpty) return null;
    return BannerAd(
      adUnitId: unitId,
      size: AdSize.banner,
      request: const AdRequest(),
      listener: BannerAdListener(
        onAdLoaded: onAdLoaded,
        onAdFailedToLoad: onAdFailedToLoad,
      ),
    )..load();
  }

  static void showRewardedAd({
    required VoidCallback onRewardEarned,
    required VoidCallback onFallbackComplete,
  }) {
    final unitId = rewardedAdUnitId;
    if (unitId.isEmpty) {
      onFallbackComplete();
      return;
    }
    RewardedAd.load(
      adUnitId: unitId,
      request: const AdRequest(),
      rewardedAdLoadCallback: RewardedAdLoadCallback(
        onAdLoaded: (ad) {
          ad.fullScreenContentCallback = FullScreenContentCallback(
            onAdDismissedFullScreenContent: (a) => a.dispose(),
            onAdFailedToShowFullScreenContent: (a, _) {
              a.dispose();
              onFallbackComplete();
            },
          );
          ad.show(onUserEarnedReward: (_, __) => onRewardEarned());
        },
        onAdFailedToLoad: (_) => onFallbackComplete(),
      ),
    );
  }

  static InterstitialAd? _interstitialAd;
  static bool _isLoadingInterstitial = false;

  static void loadInterstitialAd() {
    final unitId = interstitialAdUnitId;
    if (unitId.isEmpty || _isLoadingInterstitial || _interstitialAd != null) {
      return;
    }
    _isLoadingInterstitial = true;
    InterstitialAd.load(
      adUnitId: unitId,
      request: const AdRequest(),
      adLoadCallback: InterstitialAdLoadCallback(
        onAdLoaded: (ad) {
          _interstitialAd = ad;
          _isLoadingInterstitial = false;
        },
        onAdFailedToLoad: (_) {
          _interstitialAd = null;
          _isLoadingInterstitial = false;
        },
      ),
    );
  }

  static bool showInterstitialAd({VoidCallback? onAdCompleted}) {
    final ad = _interstitialAd;
    if (ad == null) {
      loadInterstitialAd();
      return false;
    }
    _interstitialAd = null;
    ad.fullScreenContentCallback = FullScreenContentCallback(
      onAdDismissedFullScreenContent: (a) {
        a.dispose();
        onAdCompleted?.call();
        loadInterstitialAd();
      },
      onAdFailedToShowFullScreenContent: (a, _) {
        a.dispose();
        loadInterstitialAd();
      },
    );
    ad.show();
    return true;
  }

  static void disposeInterstitialAd() {
    _interstitialAd?.dispose();
    _interstitialAd = null;
  }
}
