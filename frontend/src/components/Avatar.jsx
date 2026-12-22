import React from "react";
import { Users } from "lucide-react";
import { getAvatarGradient, getInitials } from "../lib/format";

export default function Avatar({
  user,
  conversation,
  size = "md",
  showStatus = false,
  className = "",
}) {
  const sizes = {
    xs: "w-8 h-8 text-xs",
    sm: "w-10 h-10 text-xs",
    md: "w-11 h-11 text-sm",
    lg: "w-14 h-14 text-base",
    xl: "w-24 h-24 text-2xl",
  };
  const iconSizes = {
    xs: "w-4 h-4",
    sm: "w-5 h-5",
    md: "w-5 h-5",
    lg: "w-6 h-6",
    xl: "w-10 h-10",
  };
  const dotSizes = {
    xs: "w-2.5 h-2.5 border-[1.5px]",
    sm: "w-2.5 h-2.5 border-2",
    md: "w-3 h-3 border-2",
    lg: "w-3.5 h-3.5 border-2",
    xl: "w-4 h-4 border-[3px]",
  };

  if (conversation?.is_group) {
    const imgUrl = conversation.group_image_url;
    const gradient = getAvatarGradient(conversation.name || conversation.id);
    return (
      <div className={`relative inline-flex shrink-0 ${className}`}>
        {imgUrl ? (
          <img
            src={imgUrl}
            alt={conversation.name}
            className={`${sizes[size] || sizes.md} rounded-full object-cover ring-1 ring-black/10`}
          />
        ) : (
          <div
            className={`${sizes[size] || sizes.md} rounded-full bg-gradient-to-br ${gradient} text-white flex items-center justify-center shadow-sm`}
          >
            <Users className={iconSizes[size] || iconSizes.md} />
          </div>
        )}
      </div>
    );
  }

  const name = user?.name || "User";
  const imgUrl = user?.profile_image_url;
  const gradient = getAvatarGradient(user?.phone || name);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {imgUrl ? (
        <img
          src={imgUrl}
          alt={name}
          className={`${sizes[size] || sizes.md} rounded-full object-cover ring-1 ring-black/10`}
        />
      ) : (
        <div
          className={`${sizes[size] || sizes.md} rounded-full bg-gradient-to-br ${gradient} text-white font-semibold flex items-center justify-center select-none shadow-sm`}
        >
          {getInitials(name)}
        </div>
      )}
      {showStatus && user?.is_online && (
        <span
          className={`absolute bottom-0 right-0 ${dotSizes[size] || dotSizes.md} rounded-full bg-[#25D366] border-cx-panel`}
          title="Online"
        />
      )}
    </div>
  );
}
