# AI 평가 준비 실행 근거

이 디렉터리의 `ai-baseline-v1-results.json`은 `npm run eval:ai -- --baseline --out docs/evidence/ai-baseline-v1-results.json`으로 생성한 합성 발췌 결과입니다. 모델 호출 결과가 아닙니다. 원문·정답·미입력 리뷰 양식을 포함하므로, 향후 모델 입력으로는 `modelInput`만 사용합니다.

판정·지표·최소 합격선의 기준 문서는 [METRICS 8절](../METRICS.md#8-합성-코멘트-요약-평가-v1--pm-041)입니다. 이번 자동 검증·미검증은 [ACCEPTANCE AC-040](../ACCEPTANCE.md)을 따릅니다. 테스트에 쓰인 인공 리뷰는 실제 사람 평가·제품 AI 성과가 아닙니다.
