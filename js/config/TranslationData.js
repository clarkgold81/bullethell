/**
 * 다국어 텍스트 데이터 정의
 */

export const TEXTS = {
    ko: {
        title: '피해라! 총알을!',
        btn_start: '게임 시작',
        energy_accessibility: '에너지 {energy}/{max}',
        energy_recharge: '다음 충전까지 {time}',
        energy_empty_message: '에너지가 부족해요.',
        energy_recharge_title: '에너지 부족',
        energy_recharge_confirm: '에너지가 없습니다.\n광고를 보고 충전하시겠습니까?',
        btn_energy_ad: '에너지가 모두 소진되었습니다. 광고를 보고 1개 충전',
        btn_leaderboard: '리더보드',
        btn_god: '무적 모드',
        score_label: '생존 시간',
        rank_tracker_label: '예상 순위',
        my_rank_label: '내 순위',
        label_current_rank: '현재 {rank}위',
        my_rank_value: '{rank}위',
        btn_revive:
            "<span class='revive-inner'><span class='sprite-ui ui-icon-play icon-inline'></span> 부활하기</span>",
        btn_home: '처음 화면으로',
        btn_shield_equip: '실드 장착 (광고)',
        shield_recharge_title: '실드 장착',
        shield_recharge_confirm: '광고를 보고 실드를 장착하시겠습니까?\n(다음 게임에서 1회 피격 방어)',
        shield_equipped: '실드 장착 완료!',
        shield_already_equipped: '이미 실드가 장착되었습니다.',
        shield_equipped_toast: '실드가 장착되었습니다! (다음 게임에서 1회 피격 방어)',
        hint_shield_active: '실드가 1회 피격을 방어합니다!',
        btn_ad_charge: '광고 보고 충전!',
        btn_welcome_gift: '🎁 환영 선물 받기', // [New]
        game_over_title: '앗, 내 우주선!',
        game_over_title_no_revive: '열심히 싸웠다. 수고했어!',

        // Dynamic / JS
        points_suffix: ' 점',
        item_count_suffix: '개',
        leaderboard_best_score: '나의 최고 기록',
        rank_prefix: '전체 ',
        rank_suffix: '위',
        revive_question: '이대로 포기하기엔 너무 아까운데? - ',
        survived_prefix: '',
        survived_suffix: '초 버팀',
        start_message: '시작!',
        main_title: '피해라!\n총알을!',
        loading_messages: [
            '살아남을 수 있겠어?',
            '이번엔 얼마나 버틸 수 있을까...',
            '총알은 기다려주지 않는다',
            '지금 이 순간, 집중해',
            '1위는 단 한 명뿐이야',
            '방어막이 있어도 방심은 금물',
            '다음엔 더 오래 버텨봐',
            '오늘의 1위가 될 준비됐어?'
        ],
        btn_confirm: '확인',
        btn_cancel: '취소',

        // Hints
        hint_1: '실드를 장착하면 1회 피격을 방어할 수 있습니다.',
        hint_2: '리더보드 1위에 도전해보세요!',
        hint_3: '화면을 드래그하여 총알을 피하세요!',
        hint_4: '실드가 깨지면 1.5초간 무적 상태가 됩니다.',

        item_coming_soon: 'Coming Soon',

        // Log/Leaderboard
        leaderboard_title: '리더보드',
        log_empty: '아직 기록이 없습니다.',
        log_score: '점수',
        log_time: '초',
        btn_close: '닫기',
        link_privacy: '개인정보처리방침',
        tab_all: '전체',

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
        onboarding_guide_title: '게임 안내',
        onboarding_guide_msg: '🚀 <b>화면을 드래그</b>하여 쏟아지는 총알을 피하세요!<br><br>🛡️ 로비에서 <b>실드를 장착</b>하면 1회 피격을 방어하고 1.5초간 무적이 됩니다.<br><br>⚡ 에너지는 <b>최대 2개</b>이며 1시간마다 1개씩 충전됩니다.',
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
        title: 'Dodge the Bullets!',
        btn_start: 'Start Game',
        energy_accessibility: 'Energy {energy}/{max}',
        energy_recharge: 'Next energy in {time}',
        energy_empty_message: 'Out of energy.',
        energy_recharge_title: 'Out of Energy',
        energy_recharge_confirm: 'You\'re out of energy.\nWatch an ad to recharge?',
        btn_energy_ad: 'Energy depleted. Watch an ad to recharge one',
        btn_leaderboard: 'Leaderboard',
        btn_god: 'God Mode',
        score_label: 'SURVIVED FOR',
        rank_tracker_label: 'EST. RANK',
        my_rank_label: 'MY RANK',
        label_current_rank: 'Rank #{rank}',
        my_rank_value: '#{rank}',
        btn_revive:
            "<span class='revive-inner'><span class='sprite-ui ui-icon-play icon-inline'></span> Revive</span>",
        btn_home: 'Home',
        btn_shield_equip: 'Equip Shield (Ad)',
        shield_recharge_title: 'Equip Shield',
        shield_recharge_confirm: 'Watch an ad to equip a shield?\n(Protects against 1 hit in the next game)',
        shield_equipped: 'Shield Equipped!',
        shield_already_equipped: 'Shield is already equipped.',
        shield_equipped_toast: 'Shield equipped! (Protects against 1 hit in next game)',
        hint_shield_active: 'Shield protects against 1 hit!',
        btn_ad_charge: 'Watch ad to recharge!',
        btn_welcome_gift: '🎁 Claim Welcome Gift',
        game_over_title: 'Oops, my ship!',
        game_over_title_no_revive: 'You fought well. Great job!',

        // Dynamic / JS
        points_suffix: ' Pts',
        item_count_suffix: ' ea',
        leaderboard_best_score: 'My Best Score',
        rank_prefix: 'Rank: ',
        rank_suffix: '',
        revive_question: 'Giving up so soon? - ',
        survived_prefix: 'survived for ',
        survived_suffix: 's',
        start_message: 'START!',
        main_title: 'Dodge!\nthe Bullets!',
        loading_messages: [
            'Think you can survive?',
            'How long will you last this time...',
            'Bullets won\'t wait for you',
            'Stay focused. Right now.',
            'Only one can reach the top',
            'Even a shield won\'t save a reckless dodge',
            'Next time, go further',
            'Ready to claim #1 today?'
        ],
        btn_confirm: 'Confirm',
        btn_cancel: 'Cancel',

        // Hints
        hint_1: 'Equipping a shield protects you from 1 hit.',
        hint_2: 'Challenge yourself to top the Leaderboard!',
        hint_3: 'Drag to dodge bullets!',
        hint_4: 'When shield breaks, you gain 1.5s invincibility.',

        item_coming_soon: 'Coming Soon',

        // Log/Leaderboard
        leaderboard_title: 'Leaderboard',
        log_empty: 'No records yet.',
        log_score: 'Pts',
        log_time: 's',
        btn_close: 'Close',
        link_privacy: 'Privacy Policy',
        tab_all: 'Overall',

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
        onboarding_guide_title: 'Game Guide',
        onboarding_guide_msg: '🚀 <b>Drag the screen</b> to dodge the incoming bullets!<br><br>🛡️ Equip a <b>Shield</b> in the lobby to block 1 hit and gain 1.5s invincibility.<br><br>⚡ Energy holds <b>up to 2 units</b> and recharges 1 unit every hour.',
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
