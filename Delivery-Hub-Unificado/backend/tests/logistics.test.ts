import { describe, expect, it } from "vitest";
import { calculateDeliveryFee, haversineDistanceKm, optimizeNearestNeighbor } from "@/modules/logistics/utils";

describe("logística", () => {
  it("calcula distância entre pontos conhecidos", () => {
    const distance = haversineDistanceKm(
      { latitude: -22.90556, longitude: -47.06083 },
      { latitude: -23.55052, longitude: -46.633308 },
    );
    expect(distance).toBeGreaterThan(80);
    expect(distance).toBeLessThan(110);
  });

  it("otimiza uma rota pelo vizinho mais próximo", () => {
    const result = optimizeNearestNeighbor(
      { latitude: 0, longitude: 0 },
      [
        { targetId: "longe", latitude: 0, longitude: 4 },
        { targetId: "perto", latitude: 0, longitude: 1 },
      ],
    );
    expect(result.route.map((stop) => stop.targetId)).toEqual(["perto", "longe"]);
  });

  it("aplica tarifa fixa, por quilômetro e ajuste climático", () => {
    expect(calculateDeliveryFee({
      distanceKm: 10,
      baseFee: 5,
      perKmFee: 1.5,
      weatherAdjustmentPercent: 10,
    })).toBe(22);
  });
});
