import 'dart:async';
import 'dart:io';
import 'package:in_app_purchase/in_app_purchase.dart';

typedef IapVerifyCallback = Future<Map<String, dynamic>> Function(
  String platform,
  String receiptToken,
);

typedef IapResultCallback = void Function({
  required bool success,
  required String message,
  Map<String, dynamic>? user,
});

class MusicFoxIapService {
  static const String premiumProductId = 'musicfox_premium_monthly';

  final InAppPurchase _iap = InAppPurchase.instance;
  StreamSubscription<List<PurchaseDetails>>? _subscription;
  IapVerifyCallback? _onVerifyReceipt;
  IapResultCallback? _onResult;

  void initialize({
    required IapVerifyCallback onVerifyReceipt,
    required IapResultCallback onResult,
  }) {
    _onVerifyReceipt = onVerifyReceipt;
    _onResult = onResult;
    _subscription?.cancel();
    _subscription = _iap.purchaseStream.listen(
      _handlePurchaseUpdates,
      onError: (Object err) {
        _onResult?.call(
          success: false,
          message: '스토어 결제 스트림 오류: $err',
        );
      },
    );
  }

  Future<void> _handlePurchaseUpdates(List<PurchaseDetails> purchases) async {
    for (final purchase in purchases) {
      if (purchase.status == PurchaseStatus.pending) {
        continue;
      }
      var shouldComplete = true;
      if (purchase.status == PurchaseStatus.error) {
        _onResult?.call(
          success: false,
          message: purchase.error?.message ?? '결제가 취소되었거나 실패했습니다.',
        );
      } else if (purchase.status == PurchaseStatus.canceled) {
        _onResult?.call(
          success: false,
          message: '결제가 취소되었습니다.',
        );
      } else if (purchase.status == PurchaseStatus.purchased ||
          purchase.status == PurchaseStatus.restored) {
        final platform = Platform.isIOS ? 'ios' : 'android';
        final receipt = purchase.verificationData.serverVerificationData;
        final res = await _onVerifyReceipt?.call(platform, receipt);
        if (res != null && res['ok'] == true) {
          _onResult?.call(
            success: true,
            message: 'MusicFox Premium 구독이 활성화되었습니다!',
            user: res['user'] as Map<String, dynamic>?,
          );
        } else {
          // Keep purchase pending in store queue so user can retry/restore after transient failure
          shouldComplete = false;
          _onResult?.call(
            success: false,
            message: res?['error']?.toString() ?? '영수증 서버 검증에 실패했습니다.',
          );
        }
      }

      if (shouldComplete && purchase.pendingCompletePurchase) {
        await _iap.completePurchase(purchase);
      }
    }
  }

  Future<String?> buyPremium() async {
    final available = await _iap.isAvailable();
    if (!available) {
      return Platform.isIOS
          ? 'App Store 결제를 사용할 수 없습니다.'
          : 'Google Play 결제를 사용할 수 없습니다.';
    }

    final response = await _iap.queryProductDetails({premiumProductId});
    if (response.error != null) {
      return '상품 정보를 불러오지 못했습니다: ${response.error!.message}';
    }
    if (response.productDetails.isEmpty) {
      return '스토어에 구독 상품($premiumProductId)이 아직 등록되지 않았습니다.';
    }

    final product = response.productDetails.first;
    final param = PurchaseParam(productDetails: product);
    await _iap.buyNonConsumable(purchaseParam: param);
    return null;
  }

  Future<String?> restorePurchases() async {
    final available = await _iap.isAvailable();
    if (!available) {
      return '스토어 복원을 사용할 수 없습니다.';
    }
    await _iap.restorePurchases();
    return null;
  }

  void dispose() {
    _subscription?.cancel();
    _subscription = null;
  }
}
