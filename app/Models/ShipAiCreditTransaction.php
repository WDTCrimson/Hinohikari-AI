<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int|null $recorded_by_user_id
 * @property int $amount
 * @property string|null $reason
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['recorded_by_user_id', 'amount', 'reason'])]
class ShipAiCreditTransaction extends Model
{
    /** @return Attribute<int, int> */
    protected function amount(): Attribute
    {
        return Attribute::make(
            get: fn (mixed $value): int => (int) $value,
            set: fn (mixed $value): int => (int) $value,
        );
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by_user_id');
    }
}
