<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\Sale;
use App\Models\Stand;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;

class ReportController extends Controller
{
    /**
     * Sales report for a specific stand (period: day | week | month).
     */
    public function stand(Request $request, Stand $stand): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $user->hasRole(Role::ORGANIZADOR) && $stand->user_id !== $user->id) {
            return response()->json(['message' => 'No autorizado para ver el reporte de este stand.'], 403);
        }

        [$period, $from, $to] = $this->resolvePeriodRange($request);

        $sales = $this->completedSalesInRange($from, $to)
            ->where('stand_id', $stand->id)
            ->with(['items', 'payments'])
            ->get();

        return response()->json([
            'period' => $period,
            'range' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
            ],
            'stand' => $stand->only(['id', 'name', 'slug']),
            ...$this->buildReportPayload($sales),
        ]);
    }

    /**
     * General sales report across all stands for the organizer (period: day | week | month).
     */
    public function general(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'stand_id' => ['sometimes', 'integer', 'exists:stands,id'],
        ]);

        [$period, $from, $to] = $this->resolvePeriodRange($request);

        $query = $this->completedSalesInRange($from, $to)
            ->with(['stand:id,name,slug', 'items', 'payments']);

        if (! empty($validated['stand_id'])) {
            $query->where('stand_id', $validated['stand_id']);
        }

        $sales = $query->get();

        $byStand = $sales->groupBy('stand_id')->map(function (Collection $standSales) {
            /** @var Sale $first */
            $first = $standSales->first();
            $units = $standSales->sum(fn (Sale $s) => $s->items->sum('quantity'));

            return [
                'stand_id' => $first->stand_id,
                'stand_name' => $first->stand?->name,
                'stand_slug' => $first->stand?->slug,
                'sales_count' => $standSales->count(),
                'units_sold' => (int) $units,
                'total_usd' => $this->fmt($standSales->sum('total_usd')),
                'total_bs' => $this->fmt($standSales->sum('total_bs')),
                'total_cop' => $this->fmt($standSales->sum('total_cop')),
            ];
        })->values();

        $payload = $this->buildReportPayload($sales);
        $payload['summary']['stands_with_sales'] = $byStand->count();

        return response()->json([
            'period' => $period,
            'range' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
            ],
            'summary' => $payload['summary'],
            'by_stand' => $byStand,
            'by_payment_method' => $payload['by_payment_method'],
            'by_currency' => $payload['by_currency'],
            'top_products' => $payload['top_products'],
            'daily_breakdown' => $payload['daily_breakdown'],
        ]);
    }

    /**
     * @return array{0: string, 1: Carbon, 2: Carbon}
     */
    private function resolvePeriodRange(Request $request): array
    {
        $validated = $request->validate([
            'period' => ['sometimes', 'string', Rule::in(['day', 'week', 'month'])],
            'date' => ['sometimes', 'date'],
        ]);

        $period = $validated['period'] ?? 'day';
        $anchor = isset($validated['date']) ? Carbon::parse($validated['date']) : now();

        return match ($period) {
            'week' => [$period, $anchor->copy()->startOfWeek(), $anchor->copy()->endOfWeek()],
            'month' => [$period, $anchor->copy()->startOfMonth(), $anchor->copy()->endOfMonth()],
            default => [$period, $anchor->copy()->startOfDay(), $anchor->copy()->endOfDay()],
        };
    }

    private function completedSalesInRange(Carbon $from, Carbon $to): Builder
    {
        return Sale::query()
            ->where('status', Sale::STATUS_COMPLETED)
            ->whereBetween('sold_at', [$from, $to]);
    }

    /**
     * @param  Collection<int, Sale>  $sales
     * @return array<string, mixed>
     */
    private function buildReportPayload(Collection $sales): array
    {
        $unitsSold = $sales->sum(fn (Sale $s) => $s->items->sum('quantity'));

        $summary = [
            'sales_count' => $sales->count(),
            'units_sold' => (int) $unitsSold,
            'total_usd' => $this->fmt($sales->sum('total_usd')),
            'total_bs' => $this->fmt($sales->sum('total_bs')),
            'total_cop' => $this->fmt($sales->sum('total_cop')),
            'paid_usd' => $this->fmt($sales->sum('paid_usd')),
            'paid_bs' => $this->fmt($sales->sum('paid_bs')),
            'paid_cop' => $this->fmt($sales->sum('paid_cop')),
            'change_usd' => $this->fmt($sales->sum('change_usd')),
            'change_bs' => $this->fmt($sales->sum('change_bs')),
            'change_cop' => $this->fmt($sales->sum('change_cop')),
        ];

        $allPayments = $sales->flatMap->payments;

        $byPaymentMethod = $allPayments->groupBy('method')->map(function (Collection $group, string $method) {
            return [
                'method' => $method,
                'count' => $group->count(),
                'amount_usd' => $this->fmt($group->sum('amount_usd')),
                'amount_bs' => $this->fmt($group->sum('amount_bs')),
                'amount_cop' => $this->fmt($group->sum('amount_cop')),
            ];
        })->values();

        $byCurrency = $allPayments->groupBy('currency')->map(function (Collection $group, string $currency) {
            return [
                'currency' => $currency,
                'count' => $group->count(),
                'amount' => $this->fmt($group->sum('amount')),
                'amount_usd' => $this->fmt($group->sum('amount_usd')),
            ];
        })->values();

        $topProducts = $sales->flatMap->items
            ->groupBy(fn ($item) => $item->product_id . ':' . ($item->product_variant_id ?? '0'))
            ->map(function (Collection $items) {
                $first = $items->first();

                return [
                    'product_id' => $first->product_id,
                    'product_variant_id' => $first->product_variant_id,
                    'product_name' => $first->product_name,
                    'color_name' => $first->color_name,
                    'units_sold' => (int) $items->sum('quantity'),
                    'total_usd' => $this->fmt($items->sum('subtotal_usd')),
                    'total_bs' => $this->fmt($items->sum('subtotal_bs')),
                    'total_cop' => $this->fmt($items->sum('subtotal_cop')),
                ];
            })
            ->sortByDesc('units_sold')
            ->values();

        $dailyBreakdown = $sales
            ->groupBy(fn (Sale $s) => $s->sold_at->toDateString())
            ->sortKeys()
            ->map(function (Collection $daySales, string $date) {
                return [
                    'date' => $date,
                    'sales_count' => $daySales->count(),
                    'total_usd' => $this->fmt($daySales->sum('total_usd')),
                    'total_bs' => $this->fmt($daySales->sum('total_bs')),
                    'total_cop' => $this->fmt($daySales->sum('total_cop')),
                ];
            })
            ->values();

        return [
            'summary' => $summary,
            'by_payment_method' => $byPaymentMethod,
            'by_currency' => $byCurrency,
            'top_products' => $topProducts,
            'daily_breakdown' => $dailyBreakdown,
        ];
    }

    private function fmt(float|int|string $value): string
    {
        return number_format((float) $value, 2, '.', '');
    }
}
