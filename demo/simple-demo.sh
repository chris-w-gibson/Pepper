#!/bin/bash

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
CYAN='\033[0;36m'
WHITE='\033[1;37m'
GRAY='\033[0;90m'
NC='\033[0m' # No Color
BOLD='\033[1m'

# User state
PEPPER_BALANCE=25
CURRENT_STREAK=7
PERSONA="Thrill Chaser 🎢"
SPARK_SCORE=85

# Clear screen function
clear_screen() {
    clear
}

# Show header
show_header() {
    clear_screen
    echo -e "${YELLOW}${BOLD}"
    echo "┌─────────────────────────────────────────────────────────────────┐"
    echo "│                                                                 │"
    echo "│      🌶️   P E P P E R   D A T I N G   A P P   🌶️              │"
    echo "│                                                                 │"
    echo "└─────────────────────────────────────────────────────────────────┘${NC}"
    echo -e "${WHITE}  🌶️  $PEPPER_BALANCE peppers  |  🔥 $CURRENT_STREAK day streak  |  ✨ Spark Score: $SPARK_SCORE${NC}"
    echo -e "${GRAY}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo
}

# Show coaching bubble
show_coaching() {
    local title="$1"
    local message="$2"
    echo -e "${CYAN}┌─────────────────────────────────────────────────────────────────┐${NC}"
    echo -e "${CYAN}│${NC} ${BOLD}$title${NC}"
    echo -e "${CYAN}│${NC}"
    echo -e "${CYAN}│${NC} $message"
    echo -e "${CYAN}└─────────────────────────────────────────────────────────────────┘${NC}"
    echo
    read -p "Press Enter to continue..."
}

# Main menu
show_main_menu() {
    show_header
    echo -e "${BOLD}Main Menu${NC}"
    echo
    echo -e "  ${BLUE}1)${NC} 🧭  Discovery Feed ${RED}(3 new)${NC}"
    echo -e "  ${BLUE}2)${NC} 💬  Dates Inbox"
    echo -e "  ${BLUE}3)${NC} 🏊  Dating Pool"
    echo -e "  ${BLUE}4)${NC} 👤  My Profile"
    echo -e "  ${BLUE}5)${NC} 🌶️   Pepper Store"
    echo -e "  ${GRAY}6)${NC} Exit"
    echo
}

# Discovery Feed
show_discovery() {
    show_header
    echo -e "${BLUE}${BOLD}🧭 DISCOVERY FEED${NC}"
    echo
    
    # Profile 1
    echo -e "${WHITE}┌─────────────────────────────────────────────────────────────────┐${NC}"
    echo -e "${WHITE}│${NC} ${BOLD}Sam, 28${NC} 🌊 Easy Breezy"
    echo -e "${WHITE}│${NC} ${GRAY}Beach lover, coffee addict${NC}"
    echo -e "${WHITE}│${NC} ${YELLOW}🏆 3 badges${NC}"
    echo -e "${WHITE}└─────────────────────────────────────────────────────────────────┘${NC}"
    echo
    echo -e "  ${GREEN}1) 💚 Enter Pool (Follow)${NC}"
    echo -e "  ${YELLOW}2) 🌶️  Spice Up (1 pepper)${NC}"
    echo -e "  ${GRAY}3) Skip →${NC}"
    echo
    read -p "Choose action (1-3): " action
    
    if [ "$action" = "1" ]; then
        echo -e "${GREEN}✓ Added Sam to your dating pool!${NC}"
        sleep 2
    elif [ "$action" = "2" ]; then
        if [ $PEPPER_BALANCE -gt 0 ]; then
            read -p "Write a spicy message (max 140 chars): " message
            PEPPER_BALANCE=$((PEPPER_BALANCE - 1))
            echo -e "${GREEN}🌶️  Spice message sent!${NC}"
            echo -e "${GRAY}If they don't respond in 72 hours, you'll get your pepper back.${NC}"
            sleep 3
        else
            echo -e "${RED}❌ Not enough peppers!${NC}"
            sleep 2
        fi
    fi
}

# Dates Inbox
show_dates() {
    show_header
    echo -e "${RED}${BOLD}💬 DATES INBOX${NC}"
    echo
    echo -e "${WHITE}┌─────┬────────────┬────────┬────────────────────────┬────────┐${NC}"
    echo -e "${WHITE}│ ${GREEN}●${NC}   │ Morgan     │ ${RED}🔥 14${NC}  │ Haha that's hilarious! │ 2m     │"
    echo -e "${WHITE}├─────┼────────────┼────────┼────────────────────────┼────────┤${NC}"
    echo -e "${WHITE}│ ${GREEN}●${NC}   │ Blake      │ ${RED}🔥 7${NC}   │ Want to grab coffee?   │ 1h     │"
    echo -e "${WHITE}├─────┼────────────┼────────┼────────────────────────┼────────┤${NC}"
    echo -e "${WHITE}│     │ ${GRAY}Avery${NC}      │ ${RED}🔥 3${NC}   │ ${GRAY}You: Sounds good!${NC}     │ ${GRAY}3h${NC}     │"
    echo -e "${WHITE}├─────┼────────────┼────────┼────────────────────────┼────────┤${NC}"
    echo -e "${WHITE}│     │ ${GRAY}Drew${NC}       │ ${GRAY}❄️  21${NC} │ ${GRAY}Nice meeting you!${NC}     │ ${GRAY}2d${NC}     │"
    echo -e "${WHITE}└─────┴────────────┴────────┴────────────────────────┴────────┘${NC}"
    echo
    echo -e "${GRAY}Tip: Swipe left to archive chats${NC}"
    echo
    read -p "Press Enter to continue..."
}

# Profile
show_profile() {
    show_header
    echo -e "${MAGENTA}${BOLD}👤 MY PROFILE${NC}"
    echo
    echo -e "${BOLD}✨ Spark Journey${NC}"
    echo -e "┌─────────────────────────────────────────────────────────────────┐"
    echo -e "│ Current Persona: $PERSONA                                  │"
    echo -e "│ Spark Score: $SPARK_SCORE/100                                       │"
    echo -e "│ Dating Since: 30 days ago                                       │"
    echo -e "└─────────────────────────────────────────────────────────────────┘"
    echo
    echo -e "${BOLD}🏆 My Badges${NC}"
    echo -e "  💘 ${YELLOW}First Date${NC} - Bronze"
    echo -e "  ⚡ ${WHITE}Quick Responder${NC} - Silver"  
    echo -e "  💬 ${YELLOW}Conversation Starter${NC} - Gold"
    echo
    echo -e "${BOLD}📊 Stats${NC}"
    echo -e "  Total Matches: 47"
    echo -e "  Total Dates: 12"
    echo -e "  Response Time: 2.5h avg"
    echo -e "  Current Streak: $CURRENT_STREAK days"
    echo
    
    # Badge animation
    if [ $((RANDOM % 10)) -gt 7 ]; then
        echo
        echo -e "${YELLOW}${BOLD}✨ NEW BADGE EARNED! ✨${NC}"
        echo -e "${YELLOW}🏆 Profile Pro - Gold Tier${NC}"
        echo -e "${GRAY}You've completed your profile 100%!${NC}"
        echo
    fi
    
    read -p "Press Enter to continue..."
}

# Pepper Store
show_store() {
    show_header
    echo -e "${YELLOW}${BOLD}🌶️  PEPPER STORE${NC}"
    echo
    echo -e "Current Balance: ${YELLOW}$PEPPER_BALANCE peppers${NC}"
    echo
    echo -e "${WHITE}┌────────────────┬──────────┬─────────┐${NC}"
    echo -e "${WHITE}│ Package        │ Peppers  │ Price   │${NC}"
    echo -e "${WHITE}├────────────────┼──────────┼─────────┤${NC}"
    echo -e "${WHITE}│ Starter Pack   │ 🌶️  10    │ ${GREEN}$2.99${NC}  │"
    echo -e "${WHITE}│ Spicy Bundle   │ 🌶️  50    │ ${GREEN}$9.99${NC}  │"
    echo -e "${WHITE}│ Fire Sale      │ 🌶️  100   │ ${GREEN}$16.99${NC} │"
    echo -e "${WHITE}│ Inferno Pack   │ 🌶️  500   │ ${GREEN}$69.99${NC} │"
    echo -e "${WHITE}└────────────────┴──────────┴─────────┘${NC}"
    echo
    echo -e "${GRAY}💡 Tip: Complete daily tasks to earn free peppers!${NC}"
    echo
    read -p "Press Enter to continue..."
}

# Main loop
main() {
    # Welcome message
    clear_screen
    echo -e "${GREEN}${BOLD}🌶️  Welcome to Pepper Dating App Demo!${NC}"
    sleep 2
    
    show_coaching "👋 Welcome to Pepper!" "Your dating journey starts here. Earn peppers, build streaks, and make meaningful connections!"
    
    while true; do
        show_main_menu
        read -p "Choose option (1-6): " choice
        
        case $choice in
            1) show_discovery ;;
            2) show_dates ;;
            3) 
                show_header
                echo -e "${GREEN}${BOLD}🏊 DATING POOL${NC}"
                echo
                echo "Posts from people you follow will appear here."
                echo
                read -p "Press Enter to continue..."
                ;;
            4) show_profile ;;
            5) show_store ;;
            6)
                clear_screen
                echo -e "${YELLOW}${BOLD}Thanks for using Pepper! 🌶️${NC}"
                echo
                exit 0
                ;;
            *) echo "Invalid option" ;;
        esac
    done
}

# Run the app
main