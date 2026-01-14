// 파일: src/pages/LandingPage.jsx
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";

/**
 * LandingPage - Typewriter (2 lines)
 *
 * 요구사항 정리:
 * - 로그인 전/후 문구가 "타자기처럼" 한 글자씩 나타나야 함
 * - 항상 2줄 고정 (원치 않는 자동 줄바꿈 X)
 * - 커서는 1개만 보이기 (현재 입력 중인 "마지막 끝"에만)
 * - 속도는 너무 빠르지 않게
 */
export default function LandingPage() {
  const { isLoggedIn, user } = useAuth();

  // 사용자 이름 (없으면 fallback)
  const name = user?.name || "You";

  /**
   * ✅ 타이핑 대상 2줄 텍스트를 로그인 상태에 따라 결정
   * - 1줄: "Hey there," / "Hi jong,"
   * - 2줄: "ready to start?" / "you've got this!"
   */
  const lines = useMemo(() => {
    if (isLoggedIn) {
      return [`Hi ${name},`, "you've got this!"];
    }
    return ["Hey there,", "ready to start?"];
  }, [isLoggedIn, name]);

  /**
   * ✅ 타자기 상태
   * - line1Done: 1줄 다 쳤는지
   * - i1, i2: 각 줄에서 현재까지 출력된 글자 수
   */
  const [i1, setI1] = useState(0);
  const [i2, setI2] = useState(0);

  /**
   * ✅ 속도 설정
   * - CHAR_MS: 글자 하나 나오는 속도 (클수록 느림)
   * - LINE_GAP_MS: 1줄 끝나고 2줄 시작 전 "잠깐 쉼"
   */
  const CHAR_MS = 80;      // ⬅️ 너무 빠르면 90~120까지 올리면 됨
  const LINE_GAP_MS = 320; // ⬅️ 줄 넘어갈 때 자연스러운 텀

  /**
   * ✅ 문구가 바뀌는 순간(로그인/로그아웃/이름 변경)에는
   * 타이핑을 처음부터 다시 시작해야 함
   */
  useEffect(() => {
    setI1(0);
    setI2(0);
  }, [lines]);

  /**
   * ✅ 타이핑 진행 로직
   * - 1줄을 먼저 끝까지 타이핑
   * - 그 다음 2줄 타이핑
   * - 커서는 "현재 타이핑 중인 줄" 끝에만 1개 표시
   */
  useEffect(() => {
    let t;

    // 1) 아직 1줄을 다 안 쳤으면 1줄부터 타이핑
    if (i1 < lines[0].length) {
      t = setTimeout(() => setI1((v) => v + 1), CHAR_MS);
      return () => clearTimeout(t);
    }

    // 2) 1줄은 끝났고, 2줄 시작 전 텀 (처음 1회만)
    if (i2 === 0) {
      t = setTimeout(() => setI2(1), LINE_GAP_MS);
      return () => clearTimeout(t);
    }

    // 3) 2줄 타이핑 진행
    if (i2 < lines[1].length) {
      t = setTimeout(() => setI2((v) => v + 1), CHAR_MS);
      return () => clearTimeout(t);
    }

    // 4) 둘 다 끝나면 종료 (커서만 깜빡)
    return undefined;
  }, [i1, i2, lines]);

  // ✅ 현재 화면에 보여줄 텍스트(부분 문자열)
  const visible1 = lines[0].slice(0, i1);
  const visible2 = lines[1].slice(0, i2);

  /**
   * ✅ 커서를 어느 줄에 붙일지 결정
   * - 1줄 타이핑 중이면 1줄 끝에만 커서
   * - 2줄 타이핑 시작하면 2줄 끝에만 커서
   * - 완료 후에도 마지막 줄(2줄) 끝에 커서
   */
  const cursorOnLine1 = i1 < lines[0].length;
  const cursorOnLine2 = !cursorOnLine1; // (2줄 진행/완료 포함)

  return (
    <main className="landing">
      <div className="landing-center">
        <h1 className="landing-title">
          <span className="tw">
            {/* 1줄 */}
            <span className="tw-line">
              {visible1}
              {cursorOnLine1 && <span className="cursor" />}
            </span>

            {/* 2줄 */}
            <span className="tw-line tw-last">
              {visible2}
              {cursorOnLine2 && <span className="cursor" />}
            </span>
          </span>
        </h1>

        <p className="landing-quote">
          Big goals are built by small habits—repeat them daily.
        </p>
        <p className="landing-sub">Keep it simple. Keep it moving.</p>
      </div>
    </main>
  );
}
