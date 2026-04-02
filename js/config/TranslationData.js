/**
 * 다국어 텍스트 데이터 정의
 */

export const TEXTS = {
    ko: {
        title: '총알 피하기 NEXT',
        btn_start: '게임 시작',
        btn_god: '무적 모드',
        score_label: '생존 시간',
        btn_revive:
            "<span class='revive-inner'><span class='sprite-ui ui-icon-play icon-inline'></span> 부활하기</span>",
        btn_home: '처음 화면으로',
        btn_ad_charge: '광고 보고 충전!',
        btn_welcome_gift: '🎁 환영 선물 받기', // [New]
        game_over_title: '앗, 내 우주선!',
        game_over_title_no_revive: '열심히 싸웠다. 수고했어!',

        // Dynamic / JS
        points_suffix: ' 점',
        medal_score_suffix: ' 점',
        item_count_suffix: '개',
        leaderboard_best_score: '나의 최고 기록',
        rank_prefix: '전체 ',
        rank_suffix: '위',
        revive_question: '이대로 포기하기엔 너무 아까운데? - ',
        survived_prefix: '',
        survived_suffix: '초 버팀',
        start_message: '시작!',
        main_title: '총알 피하기',
        loading_messages: [
            '총알 닦는 중...',
            '회피 각 계산 중...',
            '인공지능한테 지지 마세요...',
            '우주선 연료 채우는 중...'
        ],
        shield_tooltip: '광고 시청 시 실드 획득!',
        btn_leaderboard: "<span class='sprite-ui ui-icon-trophy icon-inline'></span> 리더보드",

        // Modal
        modal_shield_title: '실드 획득',
        modal_shield_message: '광고를 시청하고 실드 아이템을 1개 획득하시겠습니까?',
        shield_cooldown_msg: '방패 충전은 0, 6, 12, 18시에 가능합니다.\n다음 초기화까지: {time}',
        btn_confirm: '확인',
        btn_cancel: '취소',

        // Hints
        hint_1: '부활하게 되면 1번의 기회가 더 주어집니다.',
        hint_2: '실드는 한 번의 실수를 막아줍니다.',
        hint_3: '리더보드 1위에 도전해보세요!',
        hint_4: '화면을 드래그하여 총알을 피하세요!',
        hint_5: '부활하면 3초간 무적 상태가 됩니다.',
        hint_6: '실드가 없나요? 광고를 보고 충전하세요!',
        hint_7: '게임 시작 광고를 5번 보면 실드 아이템을 드려요!',
        hint_8: '일일 랭킹 1~3위에게는 실드 아이템이 지급됩니다!',
        hint_9: '매주 월요일 00:00, 주간 리더보드 TOP 3에게 영구 소장 메달을 드려요!',
        hint_10: '랭킹 항목과 메인 화면 상단에서 획득한 메달을 확인해보세요!',

        // Tooltip
        shield_empty_guide:
            "<span class='sprite-ui ui-icon-play icon-inline'></span> 광고 보고 아이템 획득!",

        shield_charge_limit_guide: '방패는 6시간마다 획득 가능합니다.',
        item_coming_soon: 'Coming Soon',

        // Log/Leaderboard
        leaderboard_title: '리더보드',
        log_empty: '아직 기록이 없습니다.',
        log_score: '점수',
        log_time: '초',
        btn_close: '닫기',
        link_privacy: '개인정보처리방침',
        tab_daily: '데일리',
        tab_weekly: '주간',
        tab_all: '전체',
        tab_medals: '메달',

        rank_reward_title: '순위 달성 보상',
        rank_reward_msg_1: '어제 데일리 리더보드 1위를 기록했습니다!',
        rank_reward_msg_2: '어제 데일리 리더보드 2위를 기록했습니다!',
        rank_reward_msg_3: '어제 데일리 리더보드 3위를 기록했습니다!',
        rank_reward_payout: '실드 {count}개가 정비소에 지급되었습니다.',
        btn_congrats: '축하합니다!',

        // Consent Modal
        consent_title: '약관 동의',
        consent_desc: '게임 이용을 위해 아래 항목에 동의가 필요합니다.',
        term_svc: '(필수) 이용약관 동의',
        term_privacy: '(필수) 개인정보 처리방침 동의',
        term_marketing: '(선택) 마케팅 정보 수신 동의(이벤트 알림 등)',
        btn_view: '[보기]',
        btn_agree_all: '동의하고 시작하기',

        // Settings
        settings_title: '설정',
        label_sound: '사운드',
        label_sound_on: 'ON',
        label_sound_off: 'OFF',
        btn_terms: '이용약관',
        btn_privacy: '개인정보처리방침',
        btn_delete_account: '계정 삭제',
        language_setting: '언어 설정',

        // Delete Account
        delete_account_confirm_title: '계정 삭제',
        delete_account_confirm_msg:
            '정말로 계정을 삭제하시겠습니까? 삭제된 계정은 복구할 수 없습니다.',
        delete_account_success: '계정이 삭제되었습니다.',
        delete_account_fail: '계정 삭제에 실패했습니다.',

        // User Info
        user_info_title: '유저 정보',
        user_name_label: '이름',
        user_id_label: '유저 ID',
        user_not_logged_in: '로그인되지 않음',

        // Name Change
        name_change_title: '이름 변경',
        name_change_desc: '새로운 이름을 입력해주세요 (최대 20자)',
        first_name_setup_desc: '게임에 사용할 이름을 입력해주세요 (최대 20자)',
        name_change_confirm: '이름을 변경하시겠습니까?',
        name_change_success: '이름이 변경되었습니다!',
        name_change_error: '이름 변경에 실패했습니다. 다시 시도해주세요.',
        name_change_error_same: '현재 이름과 같습니다.',
        name_change_error_length: '2글자 이상, 20글자 이하여야 합니다.',
        name_change_error_chars: '특수문자는 사용할 수 없습니다.',
        name_change_first_free:
            '첫번째 닉네임 수정은 무료이고, 다음번부터는 광고를 시청하고 수정할 수 있습니다.',
        name_change_watch_ad: '광고를 시청하고 닉네임을 수정하시겠습니까?',
        name_change_ad_failed: '광고를 보지 않으면 이름을 변경할 수 없습니다.',
        btn_edit: '수정',
        btn_copy: '복사',
        msg_id_copied: '유저 ID가 복사되었습니다.',

        // 기타
        exit_confirm: '게임을 종료하시겠습니까?',
        exit_title: '게임 종료',

        // 일일 보상
        daily_reward_title: '오늘의 선물!',
        today_reward_label: '오늘의 보상',
        btn_claim_reward: '보상 받기',
        btn_later: '일단은 사양할께요',
        btn_confirm_daily: '확인이요!',
        daily_reward_payout: '실드 {count}개',
        msg_ad_failed: '광고가 준비되지 않았습니다. 잠시 후 다시 시도해주세요.',
        day_1: '1일차',
        day_2: '2일차',
        day_3: '3일차',
        day_4: '4일차',
        day_5: '5일차',
        day_6: '6일차',
        day_7: '7일차',
        loading_data: '데이터 불러오는 중...',
        error_load_failed: '데이터를 불러오지 못했습니다.',
        modal_error_title: '오류',
        daily_already_claimed: '오늘 보상을 이미 받았습니다.',
        reward_claim_fail_desc: '보상 수령에 실패했습니다. 다시 시도해 주세요.',
        label_new_best: '최고 기록!',
        label_daily_best: '오늘 최고 기록!',
        label_all_time_rank: '장하다! 전체 {rank}위!',
        label_daily_rank: '장하다! 오늘 {rank}위!',
        label_daily_rank_simple: '오늘 {rank}위',
        rank_cheer_message: '너 지금 전체 {rank}위야! 좀만 힘내봐!',
        rank_daily_cheer_message: '너 지금 오늘 {dailyRank}위야! 좀만 힘내봐!',
        rank_first_message: '네가 지금 세계 1위야! 대단해!',
        rank_daily_first_message: '네가 오늘 1위야! 대단해!',

        // 버전 업데이트 알림
        update_available_title: '업데이트 알림',
        update_available_msg: '새로운 업데이트가 있습니다.'
    },
    en: {
        title: 'Bullet Hell: Neon Reflex',
        btn_start: 'Start Game',
        btn_god: 'God Mode',
        score_label: 'SURVIVED FOR',
        btn_revive:
            "<span class='revive-inner'><span class='sprite-ui ui-icon-play icon-inline'></span> Revive</span>",
        btn_home: 'Home',
        btn_ad_charge: 'Watch ad to recharge!',
        btn_welcome_gift: '🎁 Claim Welcome Gift',
        game_over_title: 'Oops, my ship!',
        game_over_title_no_revive: 'You fought well. Great job!',

        // Dynamic / JS
        points_suffix: ' Pts',
        medal_score_suffix: ' Pts',
        item_count_suffix: ' ea',
        leaderboard_best_score: 'My Best Score',
        rank_prefix: 'Rank: ',
        rank_suffix: '',
        revive_question: 'Giving up so soon? - ',
        survived_prefix: 'survived for ',
        survived_suffix: 's',
        start_message: 'START!',
        main_title: 'Bullet Hell\nNeon Reflex',
        loading_messages: [
            'Polishing bullets...',
            'Calculating dodge angles...',
            "Don't let the AI win...",
            'Refueling the spaceship...'
        ],
        shield_tooltip: 'Watch ad to get shield!',
        btn_leaderboard: "<span class='sprite-ui ui-icon-trophy icon-inline'></span> LEADERBOARD",

        // Modal
        modal_shield_title: 'Get Shield',
        modal_shield_message: 'Would you like to watch an ad and get 1 Shield item?',
        shield_cooldown_msg: 'Charge resets at 0, 6, 12, 18.\nNext reset in: {time}',
        btn_confirm: 'Confirm',
        btn_cancel: 'Cancel',

        // Hints
        hint_1: 'Revive gives you one more chance!',
        hint_2: 'A Shield protects you from one mistake.',
        hint_3: 'Challenge yourself to top the Leaderboard!',
        hint_4: 'Drag to dodge bullets!',
        hint_5: 'Invincible for 3s after revive.',
        hint_6: 'Out of shields? Watch an ad to charge!',
        hint_7: 'Get a free shield every 5 start-ads!',
        hint_8: 'Top 3 players in Daily Ranking get a Shield item!',
        hint_9: 'Every Monday at 00:00 (KST), Top 3 players get permanent Medals!',
        hint_10: 'Check your Medals in the Leaderboard and at the top of the main screen!',

        // Tooltip
        shield_empty_guide:
            "<span class='sprite-ui ui-icon-play icon-inline'></span> Watch ad to get item!",

        shield_charge_limit_guide: 'Shields can be claimed every 6 hours.',
        item_coming_soon: 'Coming Soon',

        // Log/Leaderboard
        leaderboard_title: 'Leaderboard',
        log_empty: 'No records yet.',
        log_score: 'Pts',
        log_time: 's',
        btn_close: 'Close',
        link_privacy: 'Privacy Policy',
        tab_daily: 'Daily',
        tab_weekly: 'Weekly',
        tab_all: 'Overall',
        tab_medals: 'Medals',

        rank_reward_title: 'Rank Achievement Reward',
        rank_reward_msg_1: "You were 1st in yesterday's Daily Leaderboard!",
        rank_reward_msg_2: "You were 2nd in yesterday's Daily Leaderboard!",
        rank_reward_msg_3: "You were 3rd in yesterday's Daily Leaderboard!",
        rank_reward_payout: '{count} Shields have been added to your inventory.',
        btn_congrats: 'Congratulations!',

        // Consent Modal
        consent_title: 'Terms & Privacy',
        consent_desc: 'To play, you must agree to the following:',
        term_svc: '(Required) Terms of Service',
        term_privacy: '(Required) Privacy Policy',
        term_marketing: '(Optional) Receive Marketing Info',
        btn_view: '[View]',
        btn_agree_all: 'Agree & Start',

        // Settings
        settings_title: 'Settings',
        label_sound: 'Sound',
        label_sound_on: 'ON',
        label_sound_off: 'OFF',
        btn_terms: 'Terms of Service',
        btn_privacy: 'Privacy Policy',
        btn_delete_account: 'Delete Account',
        language_setting: 'Language',

        // Delete Account
        delete_account_confirm_title: 'Delete Account',
        delete_account_confirm_msg:
            'Are you sure you want to delete your account? This action cannot be undone.',
        delete_account_success: 'Account deleted successfully.',
        delete_account_fail: 'Failed to delete account.',

        // User Info
        user_info_title: 'User Info',
        user_name_label: 'Name',
        user_id_label: 'User ID',
        user_not_logged_in: 'Not Logged In',

        // Name Change
        name_change_title: 'Change Name',
        name_change_desc: 'Please enter a new name (max 20 chars)',
        first_name_setup_desc: 'Please enter a name for the game (max 20 chars)',
        name_change_confirm: 'Do you want to change your name?',
        name_change_success: 'Name changed successfully!',
        name_change_error: 'Failed to change name. Please try again.',
        name_change_error_same: 'Same as current name.',
        name_change_error_length: 'Must be between 2 and 20 characters.',
        name_change_error_chars: 'Special characters are not allowed.',
        name_change_first_free:
            'First nickname change is free. Future changes will require watching an ad.',
        name_change_watch_ad: 'Watch an ad to change your nickname?',
        name_change_ad_failed: 'You must watch the ad to change your name.',
        btn_edit: 'Edit',
        btn_copy: 'Copy',
        msg_id_copied: 'User ID copied.',

        // 기타
        exit_confirm: 'Do you want to quit the game?',
        exit_title: 'Exit Game',

        // 일일 보상
        daily_reward_title: 'Daily Gift!',
        today_reward_label: "Today's Reward",
        btn_claim_reward: 'Claim Reward',
        btn_later: "I'm good for now",
        btn_confirm_daily: 'Got it!',
        daily_reward_payout: '{count} Shield(s)',
        msg_ad_failed: 'Advertisement not ready. Please try again later.',
        day_1: 'Day 1',
        day_2: 'Day 2',
        day_3: 'Day 3',
        day_4: 'Day 4',
        day_5: 'Day 5',
        day_6: 'Day 6',
        day_7: 'Day 7',
        loading_data: 'Loading data...',
        error_load_failed: 'Failed to load data.',
        modal_error_title: 'Error',
        daily_already_claimed: "You have already claimed today's reward.",
        reward_claim_fail_desc: 'Failed to claim reward. Please try again.',
        label_new_best: 'NEW BEST!',
        label_daily_best: 'DAILY BEST!',
        label_all_time_rank: 'Awesome! World Rank #{rank}!',
        label_daily_rank: "Awesome! Today's Rank #{rank}!",
        label_daily_rank_simple: 'Today #{rank}',
        rank_cheer_message: "You're World Rank #{rank}! Keep pushing!",
        rank_daily_cheer_message: "You're Today's Rank #{dailyRank}! Keep pushing!",
        rank_first_message: "You're #1 in the world! Amazing!",
        rank_daily_first_message: "You're #1 today! Amazing!",

        // 버전 업데이트 알림
        update_available_title: 'Update Available',
        update_available_msg: 'A new update is available.'
    }
};
