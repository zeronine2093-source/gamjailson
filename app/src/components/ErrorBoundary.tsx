import { Component, type ReactNode } from 'react';

/** 화면을 그리다 오류가 나도 하얀 화면으로 멈추지 않게, 다시 열 수 있는 안내를 보여줘요 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="phone">
        <div className="body" role="alert" style={{ justifyContent: 'center', gap: 16 }}>
          <h1 style={{ fontSize: 26 }}>화면을 열다가 문제가 생겼어요</h1>
          <p style={{ margin: 0 }}>아래 버튼을 눌러 다시 열어 주세요. 계속 안 되면 고객센터(0507-1359-2093)로 전화해 주세요.</p>
          <button className="big" type="button" onClick={() => { location.hash = '#/'; location.reload(); }}>처음 화면 다시 열기</button>
        </div>
      </div>
    );
  }
}
