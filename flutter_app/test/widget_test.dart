import 'package:flutter_test/flutter_test.dart';
import 'package:musicfox_app/main.dart';

void main() {
  testWidgets('MusicFoxApp renders title', (WidgetTester tester) async {
    await tester.pumpWidget(const MusicFoxApp());
    expect(find.text('MusicFox'), findsOneWidget);
  });
}
