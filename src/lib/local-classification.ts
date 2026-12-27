import type { Category, ClassifiedTransaction, SubscriptionKind, Transaction } from "@/types/transaction";

const categoryRules: readonly [RegExp, Category][] = [
  [/(?:식당|음식점|분식|반점|국밥|김밥|치킨|피자|레스토랑)$/, "식비"],
  [/(?:카페|커피|베이커리|제과점|찻집)$/, "카페·간식"],
  [/(?:버스|지하철|택시|철도|주차장|주유소)$/, "교통"],
  [/(?:편의점|슈퍼마켓|마트)$/, "생활·마트"],
  [/(?:약국|병원|의원|한의원|치과)$/, "의료·건강"],
  [/(?:학원|교습소)$/, "교육"],
  [/(?:호텔|항공|리조트|게스트하우스)$/, "여행"],
  [/(?:영화관|극장|미술관|박물관)$/, "문화·여가"],
  [/(?:백화점|의류점|문구점)$/, "쇼핑"],
  [/(?:도시가스|전기요금|통신요금|관리비)$/, "주거·통신"],
];

const subscriptionRules: readonly [RegExp, SubscriptionKind, Category][] = [
  [/영상\s*(?:정기\s*)?구독$/, "영상", "문화·여가"],
  [/음악\s*(?:정기\s*)?구독$/, "음악", "문화·여가"],
  [/(?:AI|소프트웨어)\s*(?:정기\s*)?구독$/i, "AI·소프트웨어", "기타"],
  [/클라우드\s*(?:정기\s*)?구독$/, "클라우드", "기타"],
  [/쇼핑\s*멤버십$/, "쇼핑멤버십", "쇼핑"],
];

export function classifyLocally(transactions: readonly Transaction[], source: string): ClassifiedTransaction[] {
  return transactions.map(({ occurredOn, merchant, amountKrw }) => {
    const name = merchant.trim();
    const subscription = subscriptionRules.find(([pattern]) => pattern.test(name));
    const category = subscription?.[2] ?? categoryRules.find(([pattern]) => pattern.test(name))?.[1] ?? "기타";
    return { occurredOn, merchant, amountKrw, source, category, subscriptionKind: subscription?.[1] ?? null };
  });
}
