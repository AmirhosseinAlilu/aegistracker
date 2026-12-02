<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Prevent accidental loss of bug history when a reporter account is removed.
     */
    public function up(): void
    {
        Schema::table('issues', function (Blueprint $table): void {
            $table->dropForeign(['reporter_id']);
            $table->foreignId('reporter_id')->nullable()->change();
            $table->foreign('reporter_id')->references('id')->on('users')->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('issues', function (Blueprint $table): void {
            $table->dropForeign(['reporter_id']);
            $table->foreignId('reporter_id')->nullable(false)->change();
            $table->foreign('reporter_id')->references('id')->on('users')->cascadeOnDelete();
        });
    }
};
